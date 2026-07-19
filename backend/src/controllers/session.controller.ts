import { Request, Response } from 'express';
import { pool } from '../config/database';
import QRCode from 'qrcode';
import logger from '../config/logger';
import { archiveOrder } from '../utils/archive';
import { emitWaiterNotification } from '../websocket/order-tracking.ws';

// Create new table session
export const createSession = async (req: Request, res: Response): Promise<void> => {
  try {
    const { tableNumber, phoneNumber, guestName, partySize, isHold } = req.body;
    
    // Validate required fields
    if (!tableNumber || !phoneNumber) {
      res.status(400).json({ error: 'Table number and phone number are required' });
      return;
    }

    // Fetch table details to validate capacity constraints
    const tableResult = await pool.query(
      'SELECT capacity FROM tables WHERE table_number = $1',
      [tableNumber]
    );
    if (tableResult.rows.length > 0) {
      const capacity = Number(tableResult.rows[0].capacity);
      if (partySize > capacity) {
        res.status(400).json({ 
          error: `Table ${tableNumber} has a capacity of ${capacity} guests. It is too small to accommodate your party of ${partySize}.` 
        });
        return;
      }
      const wastage = capacity - partySize;
      const allowedWastage = partySize >= 6 ? 2 : 1;
      if (wastage > allowedWastage) {
        res.status(400).json({
          error: `Table ${tableNumber} has a capacity of ${capacity} guests. To prevent seat wastage, it cannot be booked for a party of ${partySize} (wastage of ${wastage} seats is > ${allowedWastage}).`
        });
        return;
      }
    }

    // Check if the table number already has an active session
    const activeCheck = await pool.query(
      "SELECT id FROM table_sessions WHERE table_number = $1 AND status = 'active' AND expires_at > CURRENT_TIMESTAMP",
      [tableNumber]
    );
    if (activeCheck.rows.length > 0) {
      res.status(400).json({ error: 'This table is currently occupied or on hold by another guest.' });
      return;
    }

    // Check if the table is reserved for an upcoming booking
    const reservationCheck = await pool.query(
      `SELECT r.reservation_number, r.guest_name, r.booked_for 
       FROM reservations r
       JOIN tables t ON r.table_id = t.id
       WHERE t.table_number = $1
         AND r.status IN ('confirmed', 'pending')
         AND r.booked_for < CURRENT_TIMESTAMP + INTERVAL '4 hours'
         AND r.expires_at > CURRENT_TIMESTAMP`,
      [tableNumber]
    );
    if (reservationCheck.rows.length > 0) {
      const resv = reservationCheck.rows[0];
      const timeStr = new Date(resv.booked_for).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      res.status(400).json({ 
        error: `This table is reserved for another guest (${resv.guest_name}) starting at ${timeStr}.` 
      });
      return;
    }

    // Generate unique session code
    const sessionCodeResult = await pool.query('SELECT generate_session_code() as code');
    const sessionCode = sessionCodeResult.rows[0].code;
    
    // Extract client domain/origin to build dynamic share URL
    const origin = req.get('origin') || req.get('referer') || 'http://localhost:5173';
    const cleanOrigin = origin.endsWith('/') ? origin.slice(0, -1) : origin;
    const shareUrl = `${cleanOrigin}/session/${sessionCode}`;
    
    const intervalStr = isHold ? '10 minutes' : '4 hours';
    const sessionResult = await pool.query(
      `INSERT INTO table_sessions 
       (session_code, table_number, phone_number, guest_name, party_size, share_url, status, expires_at) 
       VALUES ($1, $2, $3, $4, $5, $6, 'active', CURRENT_TIMESTAMP + INTERVAL '${intervalStr}') 
       RETURNING *`,
      [sessionCode, tableNumber, phoneNumber, guestName || null, partySize || 2, shareUrl]
    );
    
    const session = sessionResult.rows[0];
    
    // Generate QR code
    const qrCodeData = await QRCode.toDataURL(shareUrl);
    
    // Update session with QR code
    await pool.query(
      'UPDATE table_sessions SET qr_code_data = $1 WHERE id = $2',
      [qrCodeData, session.id]
    );
    
    // Generate member ID
    const memberIdResult = await pool.query('SELECT generate_member_id() as id');
    const memberId = memberIdResult.rows[0].id;
    
    // Create host member
    const memberResult = await pool.query(
      `INSERT INTO session_members 
       (session_id, member_id, member_name, is_host) 
       VALUES ($1, $2, $3, true) 
       RETURNING *`,
      [session.id, memberId, guestName || 'Host']
    );
    
    const hostMember = memberResult.rows[0];
    
    logger.info(`Session created: ${sessionCode} for table ${tableNumber}`);
    
    // Assign waiter dynamically
    const assignedWaiterId = await assignWaiterToSession(session.id);
    if (!assignedWaiterId) {
      // Rollback the created table session and host member to keep DB state clean
      await pool.query('DELETE FROM session_members WHERE session_id = $1', [session.id]);
      await pool.query('DELETE FROM table_sessions WHERE id = $1', [session.id]);
      res.status(400).json({ 
        error: 'All waiters are currently at maximum capacity (max 5 tables). Please wait for a waiter to become available.' 
      });
      return;
    }
    
    const assignedSession = await pool.query(
      `SELECT ts.*, s.full_name as assigned_waiter_name, s.employee_id as assigned_waiter_employee_id 
       FROM table_sessions ts 
       LEFT JOIN staff s ON ts.assigned_waiter_id = s.id 
       WHERE ts.id = $1`,
      [session.id]
    );
    
    res.status(201).json({ 
      session: { ...(assignedSession.rows[0] || session), qr_code_data: qrCodeData }, 
      hostMember 
    });
  } catch (error) {
    logger.error('Error creating session:', error);
    res.status(500).json({ error: 'Failed to create session' });
  }
};

// Get session details
export const getSession = async (req: Request, res: Response): Promise<void> => {
  try {
    const { sessionCode } = req.params;
    
    // Get session
    const sessionResult = await pool.query(
      `SELECT ts.*, s.full_name as assigned_waiter_name, s.employee_id as assigned_waiter_employee_id
       FROM table_sessions ts
       LEFT JOIN staff s ON ts.assigned_waiter_id = s.id
       WHERE ts.session_code = $1`,
      [sessionCode]
    );
    
    if (sessionResult.rows.length === 0) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }
    
    const session = sessionResult.rows[0];
    
    // Get members
    const membersResult = await pool.query(
      'SELECT * FROM session_members WHERE session_id = $1 ORDER BY joined_at',
      [session.id]
    );
    
    // Get orders for this session
    const ordersResult = await pool.query(
      `SELECT o.*,
              COALESCE(
                json_agg(
                  json_build_object(
                    'id', oi.id,
                    'quantity', oi.quantity,
                    'unit_price', oi.unit_price,
                    'line_total', oi.line_total,
                    'item_name', oi.item_name,
                    'menu_item_id', oi.menu_item_id
                  )
                ) FILTER (WHERE oi.id IS NOT NULL),
                '[]'
              ) as items
       FROM orders o
       LEFT JOIN order_items oi ON o.id = oi.order_id
       WHERE o.session_id = $1
       GROUP BY o.id
       ORDER BY o.created_at DESC`,
      [session.id]
    );
    
    res.json({
      ...session,
      members: membersResult.rows,
      orders: ordersResult.rows
    });
  } catch (error) {
    logger.error('Error getting session:', error);
    res.status(500).json({ error: 'Failed to get session' });
  }
};

// Join existing session
export const joinSession = async (req: Request, res: Response): Promise<void> => {
  try {
    const { sessionCode } = req.params;
    const { memberName } = req.body;
    
    // First check if session exists at all
    const checkSessionResult = await pool.query(
      'SELECT * FROM table_sessions WHERE session_code = $1',
      [sessionCode]
    );
    
    if (checkSessionResult.rows.length === 0) {
      res.status(404).json({ error: { message: 'Session not found. Please check the session code.' } });
      return;
    }
    
    const existingSession = checkSessionResult.rows[0];
    
    // Check if session is active
    if (existingSession.status !== 'active') {
      res.status(400).json({
        error: {
          message: `This session has been ${existingSession.status}. Please create a new session or ask the host to start a new one.`
        }
      });
      return;
    }
    
    // Check if session exists and is active
    const sessionResult = await pool.query(
      'SELECT * FROM table_sessions WHERE session_code = $1 AND status = $2',
      [sessionCode, 'active']
    );
    
    if (sessionResult.rows.length === 0) {
      res.status(400).json({ error: { message: 'Invalid or expired session' } });
      return;
    }
    
    const session = sessionResult.rows[0];
    
    // Generate member ID
    const memberIdResult = await pool.query('SELECT generate_member_id() as id');
    const memberId = memberIdResult.rows[0].id;
    
    // Create member
    const memberResult = await pool.query(
      `INSERT INTO session_members 
       (session_id, member_id, member_name, is_host) 
       VALUES ($1, $2, $3, false) 
       RETURNING *`,
      [session.id, memberId, memberName || 'Guest']
    );
    
    const member = memberResult.rows[0];
    
    logger.info(`Member ${memberId} joined session ${sessionCode}`);
    
    res.status(201).json({ member, session });
  } catch (error) {
    logger.error('Error joining session:', error);
    res.status(500).json({ error: 'Failed to join session' });
  }
};

// Get session members
export const getSessionMembers = async (req: Request, res: Response): Promise<void> => {
  try {
    const { sessionCode } = req.params;
    
    // Get session
    const sessionResult = await pool.query(
      'SELECT id FROM table_sessions WHERE session_code = $1',
      [sessionCode]
    );
    
    if (sessionResult.rows.length === 0) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }
    
    // Get members
    const membersResult = await pool.query(
      'SELECT * FROM session_members WHERE session_id = $1 ORDER BY joined_at',
      [sessionResult.rows[0].id]
    );
    
    res.json(membersResult.rows);
  } catch (error) {
    logger.error('Error getting session members:', error);
    res.status(500).json({ error: 'Failed to get session members' });
  }
};

// Complete session
export const completeSession = async (req: Request, res: Response): Promise<void> => {
  try {
    const { sessionCode } = req.params;
    
    const result = await pool.query(
      `UPDATE table_sessions 
       SET status = 'completed', completed_at = CURRENT_TIMESTAMP, assigned_waiter_id = NULL 
       WHERE session_code = $1 
       RETURNING *`,
      [sessionCode]
    );
    
    if (result.rows.length === 0) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }
    
    const session = result.rows[0];
    const tableNumber = session.table_number;
    
    logger.info(`Session completed: ${sessionCode} for table ${tableNumber}`);
    
    // Archive all orders associated with this completed session
    const ordersResult = await pool.query('SELECT id FROM orders WHERE session_id = $1', [session.id]);
    if (ordersResult.rows.length > 0) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        for (const row of ordersResult.rows) {
          await archiveOrder(client, row.id);
        }
        await client.query('COMMIT');
        logger.info(`✓ Successfully archived ${ordersResult.rows.length} session orders`);
      } catch (e) {
        await client.query('ROLLBACK');
        logger.error(`Failed to archive orders for session ${session.id}:`, e);
      } finally {
        client.release();
      }
    }
    
    // Auto-Seating Trigger: Find the next eligible waiting guest in the lobby queue
    // 1. Fetch table capacity
    const tableResult = await pool.query(
      'SELECT capacity FROM tables WHERE table_number = $1',
      [tableNumber]
    );
    const capacity = tableResult.rows.length > 0 ? tableResult.rows[0].capacity : 0;
    
    // Verify table is not reserved in the next 4 hours
    const autoSeatResCheck = await pool.query(
      `SELECT r.id FROM reservations r
       JOIN tables t ON r.table_id = t.id
       WHERE t.table_number = $1
         AND r.status IN ('confirmed', 'pending')
         AND r.booked_for < CURRENT_TIMESTAMP + INTERVAL '4 hours'
         AND r.expires_at > CURRENT_TIMESTAMP`,
      [tableNumber]
    );
    
    const nextGuestResult = await pool.query(
      `SELECT * FROM waiting_queue 
       WHERE status = 'waiting' 
         AND party_size <= $1
         AND ($1 - party_size) <= CASE WHEN party_size >= 6 THEN 2 ELSE 1 END
       ORDER BY joined_at ASC
       LIMIT 1`,
      [capacity]
    );
    
    if (autoSeatResCheck.rows.length === 0 && nextGuestResult.rows.length > 0) {
      const nextGuest = nextGuestResult.rows[0];
      
      // 3. Generate unique session code
      const nextSessionCodeResult = await pool.query('SELECT generate_session_code() as code');
      const nextSessionCode = nextSessionCodeResult.rows[0].code;
      
      const origin = req.get('origin') || req.get('referer') || 'http://localhost:5173';
      const cleanOrigin = origin.endsWith('/') ? origin.slice(0, -1) : origin;
      const nextShareUrl = `${cleanOrigin}/session/${nextSessionCode}`;
      
      // 4. Create table session
      const nextSessionResult = await pool.query(
        `INSERT INTO table_sessions 
         (session_code, table_number, phone_number, guest_name, party_size, share_url, status) 
         VALUES ($1, $2, $3, $4, $5, $6, 'active') 
         RETURNING *`,
        [nextSessionCode, tableNumber, nextGuest.phone_number, nextGuest.guest_name, nextGuest.party_size, nextShareUrl]
      );
      
      const nextSession = nextSessionResult.rows[0];
      
      // 5. Generate QR code
      const nextQrCodeData = await QRCode.toDataURL(nextShareUrl);
      
      await pool.query(
        'UPDATE table_sessions SET qr_code_data = $1 WHERE id = $2',
        [nextQrCodeData, nextSession.id]
      );
      
      // 6. Generate member ID
      const nextMemberIdResult = await pool.query('SELECT generate_member_id() as id');
      const nextMemberId = nextMemberIdResult.rows[0].id;
      
      // 7. Create host member
      await pool.query(
        `INSERT INTO session_members 
         (session_id, member_id, member_name, is_host) 
         VALUES ($1, $2, $3, true)`,
        [nextSession.id, nextMemberId, nextGuest.guest_name]
      );
      
      // 8. Update queue entry status to 'seated'
      await pool.query(
        `UPDATE waiting_queue 
         SET status = 'seated', assigned_table_number = $1, session_code = $2, seated_at = CURRENT_TIMESTAMP 
         WHERE id = $3`,
        [tableNumber, nextSessionCode, nextGuest.id]
      );
      
      logger.info(`Auto-seating triggered: Waitlisted guest ${nextGuest.guest_name} (party of ${nextGuest.party_size}) automatically seated at newly freed Table ${tableNumber} (Session: ${nextSessionCode})`);
    }
    
    res.json(session);
  } catch (error) {
    logger.error('Error completing session:', error);
    res.status(500).json({ error: 'Failed to complete session' });
  }
};

// Update member active cart
export const updateMemberCart = async (req: Request, res: Response): Promise<void> => {
  try {
    const { sessionCode, memberId } = req.params;
    const { cartItems } = req.body;

    if (!cartItems) {
      res.status(400).json({ error: 'cartItems are required' });
      return;
    }

    // Get session first
    const sessionResult = await pool.query(
      'SELECT id FROM table_sessions WHERE session_code = $1 AND status = $2',
      [sessionCode, 'active']
    );

    if (sessionResult.rows.length === 0) {
      res.status(404).json({ error: 'Active session not found' });
      return;
    }

    const session = sessionResult.rows[0];

    // Update active cart
    const result = await pool.query(
      `UPDATE session_members 
       SET active_cart = $1, last_active_at = CURRENT_TIMESTAMP
       WHERE session_id = $2 AND member_id = $3
       RETURNING *`,
      [JSON.stringify(cartItems), session.id, memberId]
    );

    if (result.rows.length === 0) {
      res.status(404).json({ error: 'Member not found in session' });
      return;
    }

    res.json({ success: true, member: result.rows[0] });
  } catch (error) {
    logger.error('Error updating member cart:', error);
    res.status(500).json({ error: 'Failed to update cart' });
  }
};


// Get all active sessions
export const getActiveSessions = async (_req: Request, res: Response): Promise<void> => {
  try {
    const result = await pool.query(
      `SELECT ts.*, 
              rt.table_name,
              (SELECT COUNT(*)::int FROM session_members sm WHERE sm.session_id = ts.id) as member_count,
              (SELECT COUNT(*)::int FROM orders o WHERE o.session_id = ts.id) as order_count,
              COALESCE((SELECT SUM(o.total_amount) FROM orders o WHERE o.session_id = ts.id), 0.00) as total_amount
       FROM table_sessions ts
       LEFT JOIN tables rt ON ts.table_number = rt.table_number
       WHERE ts.status = 'active' AND ts.expires_at > CURRENT_TIMESTAMP
       ORDER BY ts.created_at DESC`
    );
    
    res.json(result.rows);
  } catch (error) {
    logger.error('Error getting active sessions:', error);
    res.status(500).json({ error: 'Failed to get active sessions' });
  }
};

// Get restaurant tables with live status or slot-specific status
export const getRestaurantTables = async (req: Request, res: Response): Promise<void> => {
  try {
    const { date, time, party_size } = req.query;

    if (date && time) {
      // Slot-specific status calculation
      const targetDate = String(date);
      const targetTime = String(time);
      const targetPartySize = party_size ? Number(party_size) : 1;

      const slotStart = new Date(`${targetDate}T${targetTime}:00+05:30`);
      if (isNaN(slotStart.getTime())) {
        res.status(400).json({ error: 'Invalid date or time format' });
        return;
      }
      const isBanquet = targetPartySize >= 20;
      const durationMs = isBanquet ? 4 * 60 * 60 * 1000 : 2 * 60 * 60 * 1000;
      const slotEnd = new Date(slotStart.getTime() + durationMs);

      // Get all tables
      const tablesResult = await pool.query(
        'SELECT * FROM tables WHERE is_active = true ORDER BY table_number'
      );

      // Get overlapping reservations
      const reservationsResult = await pool.query(
        `SELECT table_id FROM reservations
         WHERE status IN ('confirmed', 'pending')
           AND booked_for < $1
           AND expires_at > $2`,
        [slotEnd, slotStart]
      );
      const reservedTableIds = new Set(reservationsResult.rows.map(r => r.table_id));

      // Get overlapping table sessions
      const sessionsResult = await pool.query(
        `SELECT table_number FROM table_sessions
         WHERE status = 'active'
           AND created_at < $1
           AND expires_at > $2`,
        [slotEnd, slotStart]
      );
      const occupiedTableNumbers = new Set(sessionsResult.rows.map(s => Number(s.table_number)));

      const allowedWastage = targetPartySize >= 6 ? 2 : 1;

      const updatedTables = tablesResult.rows.map(t => {
        const capacity = Number(t.capacity);
        const wastage = capacity - targetPartySize;
        
        let status = 'available';
        let restrictionReason = null;

        if (isBanquet) {
          if (Number(t.table_number) !== 99) {
            status = 'restricted';
            restrictionReason = 'banquet_only';
          }
        } else {
          if (Number(t.table_number) === 99) {
            status = 'restricted';
            restrictionReason = 'regular_only';
          }
        }

        if (status === 'available') {
          if (capacity < targetPartySize) {
            status = 'restricted';
            restrictionReason = 'capacity';
          } else if (wastage > allowedWastage) {
            status = 'restricted';
            restrictionReason = 'wastage';
          } else if (occupiedTableNumbers.has(Number(t.table_number))) {
            status = 'in_use';
          } else if (reservedTableIds.has(t.id)) {
            status = 'reserved';
          }
        }

        return {
          ...t,
          status,
          restriction_reason: restrictionReason,
        };
      });

      res.json({ success: true, data: updatedTables });
      return;
    }

    // Default: Get all active tables, augmented with live session status
    const result = await pool.query(
      `SELECT rt.*,
              CASE 
                WHEN ts.id IS NOT NULL THEN 'in_use'
                WHEN EXISTS (
                  SELECT 1 FROM reservations r 
                  WHERE r.table_id = rt.id 
                    AND r.status IN ('confirmed', 'pending')
                    AND r.booked_for < CURRENT_TIMESTAMP + INTERVAL '4 hours'
                    AND r.expires_at > CURRENT_TIMESTAMP
                ) THEN 'reserved'
                ELSE 'available'
              END as status,
              ts.session_code,
              ts.party_size as current_party_size
       FROM tables rt
       LEFT JOIN table_sessions ts 
         ON rt.table_number = ts.table_number 
         AND ts.status = 'active'
         AND ts.expires_at > CURRENT_TIMESTAMP
       WHERE rt.is_active = true
       ORDER BY rt.table_number`
    );
    
    res.json({ success: true, data: result.rows });
  } catch (error) {
    logger.error('Error getting restaurant tables:', error);
    res.status(500).json({ error: 'Failed to get restaurant tables' });
  }
};

// Confirm dynamic table session (extend from 10m hold to 4h standard)
export const confirmSession = async (req: Request, res: Response): Promise<void> => {
  try {
    const { sessionCode } = req.params;
    
    const result = await pool.query(
      `UPDATE table_sessions 
       SET expires_at = CURRENT_TIMESTAMP + INTERVAL '4 hours', updated_at = CURRENT_TIMESTAMP
       WHERE session_code = $1 AND status = 'active'
       RETURNING *`,
      [sessionCode]
    );
    
    if (result.rows.length === 0) {
      res.status(404).json({ error: 'Active session not found or already expired' });
      return;
    }
    
    res.json({ success: true, session: result.rows[0] });
  } catch (error) {
    logger.error('Error confirming session:', error);
    res.status(500).json({ error: 'Failed to confirm session' });
  }
};

// Cancel table session hold
export const cancelSessionHold = async (req: Request, res: Response): Promise<void> => {
  try {
    const { sessionCode } = req.params;
    
    const result = await pool.query(
      `UPDATE table_sessions 
       SET status = 'cancelled', completed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP, assigned_waiter_id = NULL
       WHERE session_code = $1 AND status = 'active'
       RETURNING *`,
      [sessionCode]
    );
    
    if (result.rows.length === 0) {
      res.status(404).json({ error: 'Active session hold not found' });
      return;
    }
    
    res.json({ success: true, message: 'Session hold cancelled successfully' });
  } catch (error) {
    logger.error('Error cancelling session hold:', error);
    res.status(500).json({ error: 'Failed to cancel session hold' });
  }
};

// Waiter allocation with workload optimization and distribution
export const assignWaiterToSession = async (sessionId: string): Promise<string | null> => {
  try {
    // 1. Try to find a clocked-in waiter who is not on cooldown (no assignments in last 5 minutes) and has < 5 active sessions
    let waiterQuery = await pool.query(`
      SELECT s.id, s.full_name,
             COALESCE(sub.active_count, 0) as active_sessions_count,
             sub.last_assigned as last_assignment_time
      FROM staff s
      LEFT JOIN (
        SELECT assigned_waiter_id, 
               COUNT(*) as active_count,
               MAX(waiter_assigned_at) as last_assigned
        FROM table_sessions
        WHERE status = 'active'
        GROUP BY assigned_waiter_id
      ) sub ON s.id = sub.assigned_waiter_id
      WHERE s.role = 'Waiter' AND s.is_active = true
        AND COALESCE(sub.active_count, 0) < 5
        AND s.id IN (SELECT staff_id FROM staff_attendance WHERE clock_out IS NULL)
        AND s.id NOT IN (
          SELECT assigned_waiter_id FROM table_sessions
          WHERE assigned_waiter_id IS NOT NULL 
            AND status = 'active'
            AND waiter_assigned_at > CURRENT_TIMESTAMP - INTERVAL '5 minutes'
        )
      ORDER BY active_sessions_count ASC, last_assignment_time ASC NULLS FIRST
      LIMIT 1
    `);

    let waiterId = waiterQuery.rows[0]?.id || null;

    // 2. Fallback: if all clocked-in waiters are on cooldown, pick the one who has the oldest assignment (still strictly < 5 active sessions)
    if (!waiterId) {
      waiterQuery = await pool.query(`
        SELECT s.id, s.full_name,
               COALESCE(sub.active_count, 0) as active_sessions_count,
               sub.last_assigned as last_assignment_time
        FROM staff s
        LEFT JOIN (
          SELECT assigned_waiter_id, 
                 COUNT(*) as active_count,
                 MAX(waiter_assigned_at) as last_assigned
          FROM table_sessions
          WHERE status = 'active'
          GROUP BY assigned_waiter_id
        ) sub ON s.id = sub.assigned_waiter_id
        WHERE s.role = 'Waiter' AND s.is_active = true
          AND COALESCE(sub.active_count, 0) < 5
          AND s.id IN (SELECT staff_id FROM staff_attendance WHERE clock_out IS NULL)
        ORDER BY active_sessions_count ASC, last_assignment_time ASC NULLS FIRST
        LIMIT 1
      `);
      waiterId = waiterQuery.rows[0]?.id || null;
    }

    // 3. Fallback: if no waiter is clocked in, pick any active waiter with < 5 active sessions
    if (!waiterId) {
      waiterQuery = await pool.query(`
        SELECT s.id, s.full_name,
               COALESCE(sub.active_count, 0) as active_sessions_count,
               sub.last_assigned as last_assignment_time
        FROM staff s
        LEFT JOIN (
          SELECT assigned_waiter_id, 
                 COUNT(*) as active_count,
                 MAX(waiter_assigned_at) as last_assigned
          FROM table_sessions
          WHERE status = 'active'
          GROUP BY assigned_waiter_id
        ) sub ON s.id = sub.assigned_waiter_id
        WHERE s.role = 'Waiter' AND s.is_active = true
          AND COALESCE(sub.active_count, 0) < 5
        ORDER BY active_sessions_count ASC, last_assignment_time ASC NULLS FIRST
        LIMIT 1
      `);
      waiterId = waiterQuery.rows[0]?.id || null;
    }

    if (waiterId) {
      await pool.query(`
        UPDATE table_sessions 
        SET assigned_waiter_id = $1, waiter_assigned_at = CURRENT_TIMESTAMP 
        WHERE id = $2
      `, [waiterId, sessionId]);
      logger.info(`Assigned waiter ${waiterId} to table session ${sessionId}`);
      return waiterId;
    }
    return null;
  } catch (err) {
    logger.error('Error assigning waiter to session:', err);
    return null;
  }
};

// Guest rings the virtual bell to alert the assigned waiter
export const ringSessionBell = async (req: Request, res: Response): Promise<void> => {
  try {
    const { sessionCode } = req.params;
    const { memberId } = req.body;

    if (!sessionCode) {
      res.status(400).json({ error: 'Session code is required' });
      return;
    }

    // 1. Fetch active session
    const sessionResult = await pool.query(
      `SELECT ts.*, s.full_name as assigned_waiter_name
       FROM table_sessions ts
       LEFT JOIN staff s ON ts.assigned_waiter_id = s.id
       WHERE ts.session_code = $1 AND ts.status = 'active'`,
      [sessionCode]
    );

    if (sessionResult.rows.length === 0) {
      res.status(404).json({ error: 'Active session not found' });
      return;
    }

    const session = sessionResult.rows[0];

    // 2. Validate that a waiter is assigned
    if (!session.assigned_waiter_id) {
      res.status(400).json({ error: 'No waiter is currently assigned to this table. Please contact the reception desk.' });
      return;
    }

    // 3. Find calling guest/member name
    let callerName = 'Guest';
    if (memberId) {
      const memberResult = await pool.query(
        'SELECT member_name FROM session_members WHERE session_id = $1 AND member_id = $2',
        [session.id, memberId]
      );
      if (memberResult.rows.length > 0) {
        callerName = memberResult.rows[0].member_name;
      }
    } else {
      callerName = session.guest_name || 'Host';
    }

    // 4. Emit real-time notification to the assigned waiter's private socket room
    emitWaiterNotification(
      session.assigned_waiter_id,
      `🔔 Guest "${callerName}" at Table ${session.table_number} rang the virtual bell!`,
      `Table ${session.table_number}`
    );

    res.json({ success: true, message: 'Waiter has been notified successfully via virtual bell.' });
  } catch (error) {
    logger.error('Error ringing session bell:', error);
    res.status(500).json({ error: 'Failed to process virtual bell ring request.' });
  }
};


 
