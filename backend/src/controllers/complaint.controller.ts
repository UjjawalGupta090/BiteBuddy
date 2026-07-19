import { Request, Response } from 'express';
import getPrismaClient from '../config/database';
import logger from '../config/logger';

const prisma = getPrismaClient();

// Helper to calculate complaint priority
const calculatePriority = (type: string): 'low' | 'medium' | 'high' | 'critical' => {
  const criticalTypes = ['hygiene_concern', 'food_poisoning', 'safety_issue', 'abuse'];
  const highTypes = ['wrong_item', 'missing_item', 'quality_issue', 'billing_issue'];
  
  const lowerType = String(type).toLowerCase();
  
  if (criticalTypes.some(t => lowerType.includes(t))) return 'critical';
  if (highTypes.some(t => lowerType.includes(t))) return 'high';
  return 'medium';
};

// Helper to assign staff based on workload
const findAvailableStaff = async (): Promise<any | null> => {
  try {
    // Find staff with roles: manager, supervisor, admin, superAdmin
    const staffList = await prisma.staff.findMany({
      where: {
        role: { in: ['manager', 'supervisor', 'admin', 'Manager', 'Admin', 'superAdmin', 'SuperAdmin'] },
        is_active: true
      },
      include: {
        customer_complaints: {
          where: {
            status: { in: ['open', 'acknowledged', 'investigating'] }
          }
        }
      }
    });

    if (staffList.length === 0) {
      // Fallback: get any active staff
      const anyStaff = await prisma.staff.findFirst({
        where: { is_active: true }
      });
      return anyStaff;
    }

    // Sort by open complaint workload (ascending)
    staffList.sort((a, b) => a.customer_complaints.length - b.customer_complaints.length);
    return staffList[0];
  } catch (error) {
    logger.error('Error finding available staff for complaint assignment:', error);
    return null;
  }
};

// POST /api/complaints
export const createComplaint = async (req: Request, res: Response): Promise<void> => {
  try {
    const { order_id, reservation_id, complaint_type, subject, description, photo_urls, video_urls, guest_name, phone_number, session_code } = req.body;

    if (!complaint_type || !subject || !description) {
      res.status(400).json({
        success: false,
        error: { message: 'Missing required fields: complaint_type, subject, description' }
      });
      return;
    }

    let customerId = req.user ? req.user.id : null;

    if (!customerId && order_id) {
      const relatedOrder = await prisma.orders.findUnique({
        where: { id: order_id }
      });
      if (relatedOrder && relatedOrder.customer_id) {
        customerId = relatedOrder.customer_id;
      }
    }

    if (!customerId) {
      // Find guest details dynamically
      let guestName = guest_name || 'Guest Diner';
      let guestPhone = phone_number || '0000000000';

      if (session_code) {
        const session = await prisma.table_sessions.findFirst({
          where: { session_code }
        });
        if (session) {
          if (session.guest_name) guestName = session.guest_name;
          if (session.phone_number) guestPhone = session.phone_number;
        }
      }

      if (order_id) {
        const relatedOrder = await prisma.orders.findUnique({
          where: { id: order_id }
        });
        if (relatedOrder) {
          if (relatedOrder.guest_name) guestName = relatedOrder.guest_name;
          if (relatedOrder.guest_phone) guestPhone = relatedOrder.guest_phone;

          if (guestPhone === '0000000000' && relatedOrder.session_id) {
            const session = await prisma.table_sessions.findUnique({
              where: { id: relatedOrder.session_id }
            });
            if (session) {
              if (session.guest_name) guestName = session.guest_name;
              if (session.phone_number) guestPhone = session.phone_number;
            }
          }
        }
      }

      if (reservation_id) {
        const relatedRes = await prisma.reservations.findUnique({
          where: { id: reservation_id }
        });
        if (relatedRes) {
          if (relatedRes.guest_name) guestName = relatedRes.guest_name;
          if (relatedRes.guest_phone) guestPhone = relatedRes.guest_phone;
        }
      }

      // Find or create a specific customer record for this guest
      const guestEmail = `guest.${guestPhone.replace(/\s+/g, '')}@bitebuddy.com`;
      let guestCustomer = await prisma.customers.findFirst({
        where: {
          OR: [
            { email: guestEmail },
            { mobile: guestPhone }
          ]
        }
      });

      if (!guestCustomer) {
        const firstRestaurant = await prisma.restaurants.findFirst();
        const restaurantId = firstRestaurant ? firstRestaurant.id : (process.env.DEFAULT_RESTAURANT_ID || '00000000-0000-0000-0000-000000000001');
        const customerNumber = `CUST-GUEST-${Date.now()}-${Math.random().toString(36).substr(2, 4).toUpperCase()}`;
        guestCustomer = await prisma.customers.create({
          data: {
            restaurant_id: restaurantId,
            customer_number: customerNumber,
            full_name: guestName,
            email: guestEmail,
            mobile: guestPhone,
            password_hash: 'no_login_allowed_for_generic_guest',
            status: 'Active',
            customer_tier: 'Standard',
            visit_count: 1,
            total_spend_amount: 0,
            average_bill_amount: 0,
            is_deleted: false,
          }
        });
      } else if (guestCustomer.full_name === 'Guest Diner' && guestName !== 'Guest Diner') {
        // Update the guest's name if we have a real name now
        guestCustomer = await prisma.customers.update({
          where: { id: guestCustomer.id },
          data: { full_name: guestName }
        });
      }
      customerId = guestCustomer.id;
    }

    const priority = calculatePriority(complaint_type);
    const assignedStaff = await findAvailableStaff();

    const complaint = await prisma.customer_complaints.create({
      data: {
        customer_id: customerId,
        order_id: order_id || null,
        reservation_id: reservation_id || null,
        complaint_type,
        priority,
        subject,
        description,
        photo_urls: photo_urls || [],
        video_urls: video_urls || [],
        status: 'open',
        assigned_to: assignedStaff?.id || null,
      },
      include: {
        staff: {
          select: { full_name: true }
        }
      }
    });

    logger.info(`Complaint submitted successfully: ${complaint.id} (Priority: ${complaint.priority})`);
    
    if (assignedStaff) {
      logger.info(`[NOTIFICATION] Alerted staff member ${assignedStaff.full_name} for complaint assignment.`);
    }

    res.status(201).json({
      success: true,
      data: complaint,
      message: 'Complaint submitted successfully',
    });
  } catch (error: any) {
    logger.error('Error creating complaint:', error);
    res.status(500).json({ success: false, error: { message: error.message || 'Failed to submit complaint' } });
  }
};

// GET /api/complaints
export const listCustomerComplaints = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, error: { message: 'Authentication required' } });
      return;
    }

    const complaints = await prisma.customer_complaints.findMany({
      where: {
        customer_id: req.user.id,
      },
      include: {
        orders: {
          select: { order_number: true, ordered_at: true }
        },
        staff: {
          select: { full_name: true }
        }
      },
      orderBy: {
        submitted_at: 'desc',
      }
    });

    res.json({ success: true, data: complaints });
  } catch (error) {
    logger.error('Error listing customer complaints:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to fetch complaints' } });
  }
};

// GET /api/complaints/:id
export const getComplaint = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, error: { message: 'Authentication required' } });
      return;
    }

    const { id } = req.params as { id: string };

    const complaint = await prisma.customer_complaints.findUnique({
      where: { id },
      include: {
        complaint_status_history: {
          include: {
            staff: { select: { full_name: true } }
          },
          orderBy: { created_at: 'asc' }
        },
        customers: {
          select: { full_name: true, mobile: true, email: true }
        },
        staff: {
          select: { full_name: true, role: true }
        },
        orders: {
          select: { order_number: true, ordered_at: true, total_amount: true }
        }
      }
    });

    if (!complaint) {
      res.status(404).json({ success: false, error: { message: 'Complaint not found' } });
      return;
    }

    // Verify ownership (unless staff member requests it)
    const userRole = req.user.role?.toLowerCase();
    if (complaint.customer_id !== req.user.id && userRole !== 'staff' && userRole !== 'admin' && userRole !== 'manager' && userRole !== 'waiter' && userRole !== 'chef' && userRole !== 'reception' && userRole !== 'superadmin') {
      res.status(403).json({ success: false, error: { message: 'Forbidden' } });
      return;
    }

    res.json({ success: true, data: complaint });
  } catch (error) {
    logger.error('Error fetching complaint detail:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to fetch complaint detail' } });
  }
};

// PATCH /api/complaints/:id
export const updateComplaintStatus = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, error: { message: 'Authentication required' } });
      return;
    }

    const userRole = req.user.role?.toLowerCase();
    if (userRole === 'customer') {
      res.status(403).json({ success: false, error: { message: 'Insufficient permissions' } });
      return;
    }

    const { id } = req.params as { id: string };
    const { status, resolution_notes, compensation_offered, compensation_amount, assigned_to } = req.body;

    const existing = await prisma.customer_complaints.findUnique({
      where: { id }
    });

    if (!existing) {
      res.status(404).json({ success: false, error: { message: 'Complaint not found' } });
      return;
    }

    const updateData: any = {
      updated_at: new Date()
    };

    if (status) {
      updateData.status = status;
      if (status === 'acknowledged') {
        updateData.acknowledged_at = new Date();
      } else if (status === 'resolved') {
        updateData.resolved_at = new Date();
      } else if (status === 'closed') {
        updateData.closed_at = new Date();
      }
    }

    if (resolution_notes !== undefined) updateData.resolution_notes = resolution_notes;
    if (compensation_offered !== undefined) updateData.compensation_offered = compensation_offered;
    if (compensation_amount !== undefined) updateData.compensation_amount = Number(compensation_amount);
    if (assigned_to !== undefined) updateData.assigned_to = assigned_to;

    const updatedComplaint = (await prisma.customer_complaints.update({
      where: { id },
      data: updateData,
      include: {
        customers: { select: { full_name: true, mobile: true, email: true } }
      }
    })) as any;

    // Update changed_by field in the auto-generated complaint_status_history record
    try {
      const lastHistory = await prisma.complaint_status_history.findFirst({
        where: { complaint_id: id },
        orderBy: { created_at: 'desc' }
      });
      if (lastHistory && !lastHistory.changed_by) {
        await prisma.complaint_status_history.update({
          where: { id: lastHistory.id },
          data: { changed_by: req.user.id }
        });
      }
    } catch (err) {
      logger.error('Failed to attach user ID to complaint status history:', err);
    }

    logger.info(`Complaint status updated for ${updatedComplaint.complaint_number} to ${updatedComplaint.status}`);
    
    // Simulate notification update to customer
    logger.info(`[NOTIFICATION] Sent complaint status update to ${updatedComplaint.customers.email || 'N/A'}`);

    res.json({
      success: true,
      data: updatedComplaint,
      message: 'Complaint updated successfully',
    });
  } catch (error: any) {
    logger.error('Error updating complaint:', error);
    res.status(500).json({ success: false, error: { message: error.message || 'Failed to update complaint' } });
  }
};

// GET /api/admin/complaints (Admin/Staff view)
export const getPendingComplaints = async (req: Request, res: Response): Promise<void> => {
  try {
    const userRole = req.user?.role?.toLowerCase();
    if (!req.user || (userRole !== 'staff' && userRole !== 'admin' && userRole !== 'manager' && userRole !== 'waiter' && userRole !== 'chef' && userRole !== 'reception' && userRole !== 'superadmin')) {
      res.status(403).json({ success: false, error: { message: 'Insufficient permissions' } });
      return;
    }

    const complaints = await prisma.customer_complaints.findMany({
      where: {
        status: { in: ['open', 'acknowledged', 'investigating'] }
      },
      include: {
        customers: {
          select: { full_name: true, mobile: true }
        },
        orders: {
          select: { order_number: true }
        },
        staff: {
          select: { full_name: true }
        }
      },
      orderBy: [
        { priority: 'desc' }, // Order critical -> high -> medium -> low
        { submitted_at: 'asc' }
      ]
    });

    res.json({ success: true, data: complaints });
  } catch (error) {
    logger.error('Error getting pending complaints for admin:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to fetch pending complaints' } });
  }
};
