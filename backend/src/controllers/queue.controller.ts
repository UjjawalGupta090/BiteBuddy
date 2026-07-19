import { Request, Response } from 'express';
import { pool } from '../config/database';
import QRCode from 'qrcode';
import logger from '../config/logger';

// Join Queue or Auto-Seat
export const joinQueue = async (req: Request, res: Response): Promise<void> => {
  try {
    const { phoneNumber, guestName, partySize, preferredTableNumber, diningMode } = req.body;

    if (!phoneNumber || !guestName || !partySize) {
      res.status(400).json({ error: 'Phone number, guest name, and party size are required' });
      return;
    }

    const size = parseInt(partySize, 10);
    if (isNaN(size) || size <= 0) {
      res.status(400).json({ error: 'Party size must be a valid positive number' });
      return;
    }

    // Direct virtual takeaway seating check
    if (diningMode === 'take_away') {
      const tableNumber = 0; // Assigned virtual takeaway table

      // Generate unique session code
      const sessionCodeResult = await pool.query('SELECT generate_session_code() as code');
      const sessionCode = sessionCodeResult.rows[0].code;

      // Extract client domain/origin to build dynamic share URL
      const origin = req.get('origin') || req.get('referer') || 'http://localhost:5173';
      const cleanOrigin = origin.endsWith('/') ? origin.slice(0, -1) : origin;
      const shareUrl = `${cleanOrigin}/session/${sessionCode}`;

      // Create session
      const sessionResult = await pool.query(
        `INSERT INTO table_sessions 
         (session_code, table_number, phone_number, guest_name, party_size, share_url, status) 
         VALUES ($1, $2, $3, $4, $5, $6, 'active') 
         RETURNING *`,
        [sessionCode, tableNumber, phoneNumber, guestName, size, shareUrl]
      );
      
      const session = sessionResult.rows[0];

      // Generate QR code
      const qrCodeData = await QRCode.toDataURL(shareUrl);

      // Update session with QR code
      await pool.query(
        'UPDATE table_sessions SET qr_code_data = $1 WHERE id = $2',
        [qrCodeData, session.id]
      );

      // Generate guest member ID
      const memberIdResult = await pool.query('SELECT generate_member_id() as id');
      const memberId = memberIdResult.rows[0].id;

      // Create host member
      const memberResult = await pool.query(
        `INSERT INTO session_members 
         (session_id, member_id, member_name, is_host) 
         VALUES ($1, $2, $3, true) 
         RETURNING *`,
        [session.id, memberId, guestName]
      );

      const hostMember = memberResult.rows[0];

      // Save seated record to waiting_queue
      await pool.query(
        `INSERT INTO waiting_queue 
         (phone_number, guest_name, party_size, status, assigned_table_number, session_code, seated_at) 
         VALUES ($1, $2, $3, 'seated', $4, $5, CURRENT_TIMESTAMP)`,
        [phoneNumber, guestName, size, tableNumber, sessionCode]
      );

      logger.info(`Lobby Takeaway Check-in: Guest ${guestName} automatically checked in with virtual Table ${tableNumber} (Session: ${sessionCode})`);

      res.status(201).json({
        status: 'seated',
        session: { ...session, qr_code_data: qrCodeData },
        hostMember
      });
      return;
    }

    // Step 1: Look for a free physical table that fits the party size
    let freeTableResult;
    
    if (preferredTableNumber) {
      // Try to get the specifically requested table if it's free, capacity is sufficient, and wastage <= (size >= 6 ? 2 : 1)
      freeTableResult = await pool.query(
        `SELECT * FROM tables rt
         WHERE rt.is_active = true 
           AND rt.table_number = $1
           AND rt.capacity >= $2
           AND (rt.capacity - $2) <= CASE WHEN $2 >= 6 THEN 2 ELSE 1 END
           AND rt.table_number NOT IN (
             SELECT table_number FROM table_sessions 
             WHERE status = 'active' AND expires_at > CURRENT_TIMESTAMP
           )
           AND rt.id NOT IN (
             SELECT table_id FROM reservations 
             WHERE status IN ('confirmed', 'pending')
               AND booked_for < CURRENT_TIMESTAMP + INTERVAL '4 hours'
               AND expires_at > CURRENT_TIMESTAMP
           )
         LIMIT 1`,
        [preferredTableNumber, size]
      );
    }
    
    // If no preferred table, or the preferred one is taken, fall back to best fit (with capacity fits and wastage <= max wastage)
    if (!freeTableResult || freeTableResult.rows.length === 0) {
      freeTableResult = await pool.query(
        `SELECT * FROM tables rt
         WHERE rt.is_active = true 
           AND rt.capacity >= $1
           AND (rt.capacity - $1) <= CASE WHEN $1 >= 6 THEN 2 ELSE 1 END
           AND rt.table_number NOT IN (
             SELECT table_number FROM table_sessions 
             WHERE status = 'active' AND expires_at > CURRENT_TIMESTAMP
           )
           AND rt.id NOT IN (
             SELECT table_id FROM reservations 
             WHERE status IN ('confirmed', 'pending')
               AND booked_for < CURRENT_TIMESTAMP + INTERVAL '4 hours'
               AND expires_at > CURRENT_TIMESTAMP
           )
         ORDER BY rt.capacity ASC, rt.table_number ASC
         LIMIT 1`,
        [size]
      );
    }

    if (freeTableResult.rows.length > 0) {
      // Elegant Table Allotment: Seated Immediately!
      const table = freeTableResult.rows[0];
      const tableNumber = table.table_number;

      // Generate unique session code
      const sessionCodeResult = await pool.query('SELECT generate_session_code() as code');
      const sessionCode = sessionCodeResult.rows[0].code;

      // Extract client domain/origin to build dynamic share URL
      const origin = req.get('origin') || req.get('referer') || 'http://localhost:5173';
      const cleanOrigin = origin.endsWith('/') ? origin.slice(0, -1) : origin;
      const shareUrl = `${cleanOrigin}/session/${sessionCode}`;

      // Create session
      const sessionResult = await pool.query(
        `INSERT INTO table_sessions 
         (session_code, table_number, phone_number, guest_name, party_size, share_url, status) 
         VALUES ($1, $2, $3, $4, $5, $6, 'active') 
         RETURNING *`,
        [sessionCode, tableNumber, phoneNumber, guestName, size, shareUrl]
      );
      
      const session = sessionResult.rows[0];

      // Generate QR code
      const qrCodeData = await QRCode.toDataURL(shareUrl);

      // Update session with QR code
      await pool.query(
        'UPDATE table_sessions SET qr_code_data = $1 WHERE id = $2',
        [qrCodeData, session.id]
      );

      // Generate guest member ID
      const memberIdResult = await pool.query('SELECT generate_member_id() as id');
      const memberId = memberIdResult.rows[0].id;

      // Create host member
      const memberResult = await pool.query(
        `INSERT INTO session_members 
         (session_id, member_id, member_name, is_host) 
         VALUES ($1, $2, $3, true) 
         RETURNING *`,
        [session.id, memberId, guestName]
      );

      const hostMember = memberResult.rows[0];

      // Save seated record to waiting_queue
      await pool.query(
        `INSERT INTO waiting_queue 
         (phone_number, guest_name, party_size, status, assigned_table_number, session_code, seated_at) 
         VALUES ($1, $2, $3, 'seated', $4, $5, CURRENT_TIMESTAMP)`,
        [phoneNumber, guestName, size, tableNumber, sessionCode]
      );

      logger.info(`Lobby Check-in: Guest ${guestName} automatically seated at Table ${tableNumber} (Session: ${sessionCode})`);

      res.status(201).json({
        status: 'seated',
        session: { ...session, qr_code_data: qrCodeData },
        hostMember
      });
      return;
    }

    // Step 2: No free tables available -> Join the waiting queue
    const queueResult = await pool.query(
      `INSERT INTO waiting_queue 
       (phone_number, guest_name, party_size, status) 
       VALUES ($1, $2, $3, 'waiting') 
       RETURNING *`,
      [phoneNumber, guestName, size]
    );

    const queueEntry = queueResult.rows[0];

    // Calculate queue position
    const positionResult = await pool.query(
      `SELECT COUNT(*) as position FROM waiting_queue
       WHERE status = 'waiting' AND joined_at < $1`,
      [queueEntry.joined_at]
    );

    const position = parseInt(positionResult.rows[0].position, 10);

    logger.info(`Lobby Check-in: Guest ${guestName} (party of ${size}) waitlisted at position ${position + 1}`);

    res.status(201).json({
      status: 'waiting',
      queueId: queueEntry.id,
      position: position + 1,
      partySize: size,
      guestName
    });
  } catch (error) {
    logger.error('Error joining queue:', error);
    res.status(500).json({ error: 'Failed to join queue' });
  }
};

// Check guest waitlist status & queue position
export const getQueueStatus = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const queueResult = await pool.query(
      'SELECT * FROM waiting_queue WHERE id = $1',
      [id]
    );

    if (queueResult.rows.length === 0) {
      res.status(404).json({ error: 'Waitlist entry not found' });
      return;
    }

    const queueEntry = queueResult.rows[0];

    if (queueEntry.status !== 'waiting') {
      let session = null;
      let hostMember = null;
      
      if (queueEntry.status === 'seated' && queueEntry.session_code) {
        const sessionResult = await pool.query(
          'SELECT * FROM table_sessions WHERE session_code = $1',
          [queueEntry.session_code]
        );
        
        if (sessionResult.rows.length > 0) {
          session = sessionResult.rows[0];
          const memberResult = await pool.query(
            'SELECT * FROM session_members WHERE session_id = $1 AND is_host = true',
            [session.id]
          );
          if (memberResult.rows.length > 0) {
            hostMember = memberResult.rows[0];
          }
        }
      }

      res.json({
        status: queueEntry.status,
        assignedTableNumber: queueEntry.assigned_table_number,
        sessionCode: queueEntry.session_code,
        guestName: queueEntry.guest_name,
        session,
        hostMember
      });
      return;
    }

    // Calculate dynamic queue position
    const positionResult = await pool.query(
      `SELECT COUNT(*) as position FROM waiting_queue
       WHERE status = 'waiting' AND joined_at < $1`,
      [queueEntry.joined_at]
    );

    const position = parseInt(positionResult.rows[0].position, 10);

    res.json({
      status: 'waiting',
      queueId: queueEntry.id,
      position: position + 1,
      partySize: queueEntry.party_size,
      guestName: queueEntry.guest_name,
      joinedAt: queueEntry.joined_at
    });
  } catch (error) {
    logger.error('Error getting queue status:', error);
    res.status(500).json({ error: 'Failed to get queue status' });
  }
};

// Cancel waitlist entry
export const cancelQueue = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      `UPDATE waiting_queue 
       SET status = 'cancelled' 
       WHERE id = $1 
       RETURNING *`,
      [id]
    );

    if (result.rows.length === 0) {
      res.status(404).json({ error: 'Waitlist entry not found' });
      return;
    }

    logger.info(`Waitlist cancelled for: ${result.rows[0].guest_name}`);

    res.json({ success: true, message: 'Waitlist entry cancelled' });
  } catch (error) {
    logger.error('Error cancelling waitlist entry:', error);
    res.status(500).json({ error: 'Failed to cancel waitlist entry' });
  }
};

// Get all active waitlisted entries
export const getQueueList = async (_req: Request, res: Response): Promise<void> => {
  try {
    const result = await pool.query(
      `SELECT * FROM waiting_queue 
       WHERE status = 'waiting' 
       ORDER BY joined_at ASC`
    );

    res.json(result.rows);
  } catch (error) {
    logger.error('Error getting waitlist list:', error);
    res.status(500).json({ error: 'Failed to get waitlist' });
  }
};

// Manually Seat a Waitlisted Guest
export const seatQueueEntry = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { tableNumber } = req.body;

    if (!tableNumber) {
      res.status(400).json({ error: 'Table number is required' });
      return;
    }

    // Verify waitlist entry exists and is active
    const queueResult = await pool.query(
      'SELECT * FROM waiting_queue WHERE id = $1 AND status = $2',
      [id, 'waiting']
    );

    if (queueResult.rows.length === 0) {
      res.status(404).json({ error: 'Active waitlist entry not found' });
      return;
    }

    const queueEntry = queueResult.rows[0];

    // Check if the table number is currently free
    const activeSessionCheck = await pool.query(
      "SELECT id FROM table_sessions WHERE table_number = $1 AND status = 'active' AND expires_at > CURRENT_TIMESTAMP",
      [tableNumber]
    );

    if (activeSessionCheck.rows.length > 0) {
      res.status(400).json({ error: `Table ${tableNumber} is currently occupied` });
      return;
    }

    // Check if the table is reserved
    const reservationCheck = await pool.query(
      `SELECT r.guest_name FROM reservations r
       JOIN tables t ON r.table_id = t.id
       WHERE t.table_number = $1
         AND r.status IN ('confirmed', 'pending')
         AND r.booked_for < CURRENT_TIMESTAMP + INTERVAL '4 hours'
         AND r.expires_at > CURRENT_TIMESTAMP`,
      [tableNumber]
    );

    if (reservationCheck.rows.length > 0) {
      res.status(400).json({ error: `Table ${tableNumber} is reserved for another guest (${reservationCheck.rows[0].guest_name})` });
      return;
    }

    // Generate unique session code
    const sessionCodeResult = await pool.query('SELECT generate_session_code() as code');
    const sessionCode = sessionCodeResult.rows[0].code;

    const origin = req.get('origin') || req.get('referer') || 'http://localhost:5173';
    const cleanOrigin = origin.endsWith('/') ? origin.slice(0, -1) : origin;
    const shareUrl = `${cleanOrigin}/session/${sessionCode}`;

    // Create session
    const sessionResult = await pool.query(
      `INSERT INTO table_sessions 
       (session_code, table_number, phone_number, guest_name, party_size, share_url, status) 
       VALUES ($1, $2, $3, $4, $5, $6, 'active') 
       RETURNING *`,
      [sessionCode, tableNumber, queueEntry.phone_number, queueEntry.guest_name, queueEntry.party_size, shareUrl]
    );

    const session = sessionResult.rows[0];

    const qrCodeData = await QRCode.toDataURL(shareUrl);

    await pool.query(
      'UPDATE table_sessions SET qr_code_data = $1 WHERE id = $2',
      [qrCodeData, session.id]
    );

    // Generate guest member ID
    const memberIdResult = await pool.query('SELECT generate_member_id() as id');
    const memberId = memberIdResult.rows[0].id;

    // Create host member
    const memberResult = await pool.query(
      `INSERT INTO session_members 
       (session_id, member_id, member_name, is_host) 
       VALUES ($1, $2, $3, true) 
       RETURNING *`,
      [session.id, memberId, queueEntry.guest_name]
    );

    const hostMember = memberResult.rows[0];

    // Update waitlist entry to seated
    await pool.query(
      `UPDATE waiting_queue 
       SET status = 'seated', assigned_table_number = $1, session_code = $2, seated_at = CURRENT_TIMESTAMP 
       WHERE id = $3`,
      [tableNumber, sessionCode, id]
    );

    logger.info(`Manual Seating: Guest ${queueEntry.guest_name} seated at Table ${tableNumber}`);

    res.json({
      success: true,
      session: { ...session, qr_code_data: qrCodeData },
      hostMember
    });
  } catch (error) {
    logger.error('Error seating queue entry:', error);
    res.status(500).json({ error: 'Failed to seat waitlist guest' });
  }
};
