import { Request, Response } from 'express';
import getPrismaClient from '../config/database';
import logger from '../config/logger';

const prisma = getPrismaClient();

// Helper to check table availability for a specific date, time, and party size
export const checkTableAvailability = async (
  branchId: string,
  dateStr: string,
  timeStr: string,
  partySize: number,
  excludeReservationId?: string,
  isBanquet: boolean = false
): Promise<any[]> => {
  // Parse date and time in local/UTC format
  const reservationStart = new Date(`${dateStr}T${timeStr}:00+05:30`);
  if (isNaN(reservationStart.getTime())) {
    throw new Error('Invalid date or time format');
  }
  
  // Banquet hall bookings last 4 hours, regular tables last 2 hours
  const durationMs = isBanquet ? 4 * 60 * 60 * 1000 : 2 * 60 * 60 * 1000;
  const reservationEnd = new Date(reservationStart.getTime() + durationMs);

  // Get active tables at the branch that fit the party size
  const tables = await prisma.tables.findMany({
    where: {
      OR: branchId ? [
        { branch_id: branchId },
        { branch_id: null }
      ] : [
        { branch_id: null }
      ],
      capacity: { gte: partySize },
      is_active: true,
      // If it is a banquet booking, only allow table 99 (Banquet Hall). Otherwise, exclude table 99.
      table_number: isBanquet ? 99 : { not: 99 },
    },
  });

  if (tables.length === 0) {
    return [];
  }

  // Find reservations that overlap with this slot
  const conflictingReservations = await prisma.reservations.findMany({
    where: {
      table_id: { in: tables.map((t) => t.id) },
      status: { in: ['confirmed', 'pending'] },
      id: excludeReservationId ? { not: excludeReservationId } : undefined,
      booked_for: { lt: reservationEnd },
      expires_at: { gt: reservationStart },
    },
    select: {
      table_id: true,
    },
  });

  // Find active table sessions that overlap with this slot
  const conflictingSessions = await prisma.table_sessions.findMany({
    where: {
      status: 'active',
      created_at: { lt: reservationEnd },
      expires_at: { gt: reservationStart },
    },
    select: {
      table_number: true,
    },
  });

  const takenTableNumbers = new Set(conflictingSessions.map((s) => s.table_number));
  const takenTableIds = new Set(conflictingReservations.map((r) => r.table_id).filter(Boolean) as string[]);

  // Return tables that are not reserved and not occupied in an active session
  return tables.filter((t) => !takenTableIds.has(t.id) && !takenTableNumbers.has(t.table_number));
};

// GET /api/reservations/availability
export const getAvailability = async (req: Request, res: Response): Promise<void> => {
  try {
    const { branch_id, date, time, party_size } = req.query;

    if (!branch_id || !date || !time || !party_size) {
      res.status(400).json({
        success: false,
        error: { message: 'Missing required parameters: branch_id, date, time, party_size' },
      });
      return;
    }

    const isBanquet = Number(party_size) >= 20 || req.query.is_banquet === 'true' || req.query.table_preference === 'banquet_hall';

    const availableTables = await checkTableAvailability(
      String(branch_id),
      String(date),
      String(time),
      Number(party_size),
      undefined,
      isBanquet
    );

    res.json({
      success: true,
      data: {
        isAvailable: availableTables.length > 0,
        availableCount: availableTables.length,
        tables: availableTables.map((t) => ({
          id: t.id,
          table_number: t.table_number,
          table_name: t.table_name,
          capacity: t.capacity,
          section: t.section,
        })),
      },
    });
  } catch (error: any) {
    logger.error('Error checking availability:', error);
    res.status(500).json({ success: false, error: { message: error.message || 'Failed to check availability' } });
  }
};

// GET /api/reservations/slots
export const getAvailableSlots = async (req: Request, res: Response): Promise<void> => {
  try {
    const { branch_id, date, party_size } = req.query;

    if (!branch_id || !date || !party_size) {
      res.status(400).json({
        success: false,
        error: { message: 'Missing required parameters: branch_id, date, party_size' },
      });
      return;
    }

    const isBanquet = Number(party_size) >= 20 || req.query.is_banquet === 'true' || req.query.table_preference === 'banquet_hall';

    // Banquet bookings have lunch (11:30) and dinner (18:30) slots. Regular has 2-hour slots.
    const slots = isBanquet
      ? ['11:30', '18:30']
      : [
          '11:00', '11:30', '12:00', '12:30', '13:00', '13:30',
          '19:00', '19:30', '20:00', '20:30', '21:00'
        ];

    const slotResults = await Promise.all(
      slots.map(async (time) => {
        try {
          const available = await checkTableAvailability(
            String(branch_id),
            String(date),
            time,
            Number(party_size),
            undefined,
            isBanquet
          );
          return {
            time,
            available: available.length > 0,
            remaining_tables: available.length,
          };
        } catch (e) {
          return {
            time,
            available: false,
            remaining_tables: 0,
          };
        }
      })
    );

    res.json({ success: true, data: slotResults });
  } catch (error: any) {
    logger.error('Error fetching available slots:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to fetch slots' } });
  }
};

// POST /api/reservations
export const createReservation = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, error: { message: 'Authentication required' } });
      return;
    }

    const { branch_id, date, time, party_size, table_preference, special_occasion, special_requests, online_preferences, preferred_table_id } = req.body;

    if (!branch_id || !date || !time || !party_size) {
      res.status(400).json({
        success: false,
        error: { message: 'Missing required parameters: branch_id, date, time, party_size' },
      });
      return;
    }

    const isBanquet = Number(party_size) >= 20 || req.body.is_banquet === true || req.body.table_preference === 'banquet_hall';

    // Check availability
    const availableTables = await checkTableAvailability(
      String(branch_id),
      String(date),
      String(time),
      Number(party_size),
      undefined,
      isBanquet
    );

    if (availableTables.length === 0) {
      res.status(409).json({
        success: false,
        error: { message: isBanquet ? 'Banquet Hall is not available for this slot' : 'No tables available for the selected slot and party size' },
      });
      return;
    }

    // Assign best-fit or preferred table
    let assignedTable;
    if (preferred_table_id) {
      assignedTable = availableTables.find(t => t.id === preferred_table_id);
      if (!assignedTable) {
        res.status(409).json({
          success: false,
          error: { message: 'The selected table is no longer available. Please select another.' }
        });
        return;
      }
    } else {
      const sortedTables = availableTables.sort((a, b) => a.capacity - b.capacity);
      assignedTable = sortedTables[0];
    }

    const reservationStart = new Date(`${date}T${time}:00+05:30`);
    const durationMs = isBanquet ? 4 * 60 * 60 * 1000 : 2 * 60 * 60 * 1000;
    const reservationEnd = new Date(reservationStart.getTime() + durationMs);

    const reservationNumber = `RES-${Date.now()}-${Math.random().toString(36).substr(2, 4).toUpperCase()}`;

    // Fetch customer details for default name and phone
    const customer = await prisma.customers.findUnique({
      where: { id: req.user.id }
    });

    const guestName = customer?.full_name || 'Guest';
    const guestPhone = customer?.mobile || '';

    const reservation = await prisma.reservations.create({
      data: {
        restaurant_id: req.user.restaurantId || process.env.DEFAULT_RESTAURANT_ID || '00000000-0000-0000-0000-000000000001',
        table_id: assignedTable.id,
        customer_id: req.user.id,
        reservation_number: reservationNumber,
        guest_name: guestName,
        guest_phone: guestPhone,
        party_size: Number(party_size),
        booking_type: isBanquet ? 'banquet' : (req.body.booking_type || 'online'),
        mode: 'online',
        booked_for: reservationStart,
        expires_at: reservationEnd,
        status: 'confirmed',
        table_preference: isBanquet ? 'banquet_hall' : (table_preference || 'any'),
        special_occasion: special_occasion || 'none',
        special_requests: special_requests || null,
        online_preferences: online_preferences || {},
      },
      include: {
        tables: true,
      },
    });

    logger.info(`Reservation created: ${reservation.reservation_number} for customer ${req.user.id}`);
    logger.info(`[NOTIFICATION] Sent booking confirmation for ${reservation.reservation_number} to ${customer?.email || 'N/A'}`);

    res.status(201).json({
      success: true,
      data: reservation,
      message: 'Reservation created successfully',
    });
  } catch (error: any) {
    logger.error('Error creating reservation:', error);
    res.status(500).json({ success: false, error: { message: error.message || 'Failed to create reservation' } });
  }
};

// GET /api/reservations
export const listReservations = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, error: { message: 'Authentication required' } });
      return;
    }

    const reservations = await prisma.reservations.findMany({
      where: {
        customer_id: req.user.id,
      },
      include: {
        tables: true,
      },
      orderBy: {
        booked_for: 'desc',
      },
    });

    res.json({ success: true, data: reservations });
  } catch (error) {
    logger.error('Error listing reservations:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to fetch reservations' } });
  }
};

// GET /api/reservations/:id
export const getReservation = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, error: { message: 'Authentication required' } });
      return;
    }

    const { id } = req.params as { id: string };

    const reservation = await prisma.reservations.findUnique({
      where: { id },
      include: { tables: true },
    });

    if (!reservation) {
      res.status(404).json({ success: false, error: { message: 'Reservation not found' } });
      return;
    }

    if (reservation.customer_id !== req.user.id) {
      res.status(403).json({ success: false, error: { message: 'Forbidden' } });
      return;
    }

    res.json({ success: true, data: reservation });
  } catch (error) {
    logger.error('Error getting reservation detail:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to fetch reservation' } });
  }
};

// PATCH /api/reservations/:id
export const updateReservation = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, error: { message: 'Authentication required' } });
      return;
    }

    const { id } = req.params as { id: string };
    const { date, time, party_size, table_preference, special_occasion, special_requests, online_preferences } = req.body;

    const existing = await prisma.reservations.findUnique({
      where: { id },
    });

    if (!existing) {
      res.status(404).json({ success: false, error: { message: 'Reservation not found' } });
      return;
    }

    if (existing.customer_id !== req.user.id) {
      res.status(403).json({ success: false, error: { message: 'Forbidden' } });
      return;
    }

    if (!['confirmed', 'pending'].includes(existing.status || '')) {
      res.status(400).json({ success: false, error: { message: 'Cannot modify a reservation that is not active' } });
      return;
    }

    const updates: any = {};
    let assignedTableId = existing.table_id;

    if (date || time || party_size) {
      const targetDate = date || (existing.booked_for ? existing.booked_for.toISOString().split('T')[0] : '');
      const targetTime = time || (existing.booked_for ? existing.booked_for.toISOString().split('T')[1].slice(0, 5) : '');
      const targetPartySize = party_size !== undefined ? Number(party_size) : existing.party_size;

      if (!targetDate || !targetTime) {
        res.status(400).json({ success: false, error: { message: 'Missing date or time context for modification' } });
        return;
      }

      const isBanquet = targetPartySize >= 20 || req.body.is_banquet === true || req.body.table_preference === 'banquet_hall' || existing.booking_type === 'banquet';

      // Check availability excluding current reservation
      const availableTables = await checkTableAvailability(
        existing.restaurant_id,
        targetDate,
        targetTime,
        targetPartySize,
        id,
        isBanquet
      );

      if (availableTables.length === 0) {
        res.status(409).json({
          success: false,
          error: { message: isBanquet ? 'Banquet Hall is not available for this slot' : 'No tables available for the updated slot and party size' },
        });
        return;
      }

      const sortedTables = availableTables.sort((a, b) => a.capacity - b.capacity);
      const assignedTable = sortedTables[0];
      assignedTableId = assignedTable.id;

      const reservationStart = new Date(`${targetDate}T${targetTime}:00+05:30`);
      const durationMs = isBanquet ? 4 * 60 * 60 * 1000 : 2 * 60 * 60 * 1000;
      const reservationEnd = new Date(reservationStart.getTime() + durationMs);

      updates.booked_for = reservationStart;
      updates.expires_at = reservationEnd;
      updates.table_id = assignedTableId;
      updates.party_size = targetPartySize;
      
      if (isBanquet) {
        updates.booking_type = 'banquet';
        updates.table_preference = 'banquet_hall';
      }
    }

    if (table_preference !== undefined && updates.table_preference === undefined) updates.table_preference = table_preference;
    if (special_occasion !== undefined) updates.special_occasion = special_occasion;
    if (special_requests !== undefined) updates.special_requests = special_requests;
    if (online_preferences !== undefined) updates.online_preferences = online_preferences;

    updates.updated_at = new Date();

    const updatedReservation = await prisma.reservations.update({
      where: { id },
      data: updates,
      include: { tables: true },
    });

    logger.info(`Reservation updated: ${updatedReservation.reservation_number}`);
    res.json({
      success: true,
      data: updatedReservation,
      message: 'Reservation updated successfully',
    });
  } catch (error: any) {
    logger.error('Error updating reservation:', error);
    res.status(500).json({ success: false, error: { message: error.message || 'Failed to update reservation' } });
  }
};

// DELETE /api/reservations/:id
export const cancelReservation = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, error: { message: 'Authentication required' } });
      return;
    }

    const { id } = req.params as { id: string };
    const { reason } = req.body;

    const existing = await prisma.reservations.findUnique({
      where: { id },
    });

    if (!existing) {
      res.status(404).json({ success: false, error: { message: 'Reservation not found' } });
      return;
    }

    if (existing.customer_id !== req.user.id) {
      res.status(403).json({ success: false, error: { message: 'Forbidden' } });
      return;
    }

    const reservation = await prisma.reservations.update({
      where: { id },
      data: {
        status: 'cancelled',
        special_requests: reason ? `Cancellation reason: ${reason}` : existing.special_requests,
        updated_at: new Date(),
      },
    });

    logger.info(`Reservation cancelled: ${reservation.reservation_number}`);
    logger.info(`[NOTIFICATION] Sent booking cancellation for ${reservation.reservation_number}`);

    res.json({
      success: true,
      data: reservation,
      message: 'Reservation cancelled successfully',
    });
  } catch (error) {
    logger.error('Error cancelling reservation:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to cancel reservation' } });
  }
};
