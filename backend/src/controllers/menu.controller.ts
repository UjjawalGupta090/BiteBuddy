import { Request, Response } from 'express';
import getPrismaClient from '../config/database';
import logger from '../config/logger';

const prisma = getPrismaClient();

// Get all menu categories
export const getCategories = async (_req: Request, res: Response): Promise<void> => {
  try {
    const categories = await prisma.menu_categories.findMany({
      where: { is_active: true },
      orderBy: { display_order: 'asc' },
    });
    res.json({ success: true, data: categories });
  } catch (error) {
    logger.error('Error fetching categories:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to fetch categories' } });
  }
};

// Get menu items
export const getMenuItems = async (req: Request, res: Response): Promise<void> => {
  try {
    const { category, search, isVeg, available } = req.query;
    const where: any = { is_deleted: false, is_active: true };
    
    if (category) {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(category));
      if (isUuid) {
        where.category_id = String(category);
      } else {
        const foundCategory = await prisma.menu_categories.findFirst({
          where: {
            name: {
              equals: String(category),
              mode: 'insensitive',
            },
          },
        });
        if (foundCategory) {
          where.category_id = foundCategory.id;
        } else {
          where.category_id = '00000000-0000-0000-0000-000000000000';
        }
      }
    }
    if (search) where.name = { contains: String(search), mode: 'insensitive' };
    if (isVeg === 'true') where.is_veg = true;
    if (available === 'true') where.is_available = true;

    const items = await prisma.menu_items.findMany({
      where,
      include: {
        menu_categories: { select: { name: true } },
        customisation_groups: {
          include: { customisation_options: true },
        },
      },
      orderBy: { name: 'asc' },
    });

    const formattedItems = items.map(item => ({
      ...item,
      category: item.menu_categories?.name || 'other'
    }));

    res.json({ success: true, data: formattedItems });
  } catch (error) {
    logger.error('Error fetching menu items:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to fetch menu items' } });
  }
};

// Get menu item by ID
export const getMenuItem = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params as { id: string };
    const item = await prisma.menu_items.findUnique({
      where: { id },
      include: {
        menu_categories: true,
        customisation_groups: { include: { customisation_options: true } },
        item_pairings_item_pairings_item_idTomenu_items: {
          include: { menu_items_item_pairings_paired_item_idTomenu_items: true },
        },
      },
    });

    if (!item || item.is_deleted) {
      res.status(404).json({ success: false, error: { message: 'Menu item not found' } });
      return;
    }

    res.json({ success: true, data: item });
  } catch (error) {
    logger.error('Error fetching menu item:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to fetch menu item' } });
  }
};

// Create menu item
export const createMenuItem = async (req: Request, res: Response): Promise<void> => {
  try {
    const item = await prisma.menu_items.create({ data: { ...req.body, restaurant_id: process.env.DEFAULT_RESTAURANT_ID! } });
    logger.info(`Menu item created: ${item.id}`);
    res.status(201).json({ success: true, data: item, message: 'Menu item created successfully' });
  } catch (error) {
    logger.error('Error creating menu item:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to create menu item' } });
  }
};

// Update menu item
export const updateMenuItem = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params as { id: string };
    const item = await prisma.menu_items.update({ where: { id }, data: req.body });
    logger.info(`Menu item updated: ${id}`);
    res.json({ success: true, data: item, message: 'Menu item updated successfully' });
  } catch (error) {
    logger.error('Error updating menu item:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to update menu item' } });
  }
};

// Delete menu item
export const deleteMenuItem = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params as { id: string };
    await prisma.menu_items.update({ where: { id }, data: { is_deleted: true } });
    logger.info(`Menu item deleted: ${id}`);
    res.json({ success: true, message: 'Menu item deleted successfully' });
  } catch (error) {
    logger.error('Error deleting menu item:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to delete menu item' } });
  }
};

 
