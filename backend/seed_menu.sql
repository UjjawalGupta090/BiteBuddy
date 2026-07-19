-- Get the default restaurant ID
DO $$
DECLARE
    v_restaurant_id UUID;
    v_cat_appetizer UUID := uuid_generate_v4();
    v_cat_main UUID := uuid_generate_v4();
    v_cat_dessert UUID := uuid_generate_v4();
    v_cat_beverage UUID := uuid_generate_v4();
    v_cat_special UUID := uuid_generate_v4();
BEGIN
    SELECT id INTO v_restaurant_id FROM restaurants LIMIT 1;
    
    IF v_restaurant_id IS NULL THEN
        RAISE EXCEPTION 'No restaurant found';
    END IF;

    -- Clear existing menu just in case (though it's empty)
    DELETE FROM menu_categories WHERE restaurant_id = v_restaurant_id;

    -- Insert Categories
    INSERT INTO menu_categories (id, restaurant_id, name, display_order, is_active) VALUES
    (v_cat_appetizer, v_restaurant_id, 'appetizer', 1, true),
    (v_cat_main, v_restaurant_id, 'main_course', 2, true),
    (v_cat_dessert, v_restaurant_id, 'dessert', 3, true),
    (v_cat_beverage, v_restaurant_id, 'beverage', 4, true),
    (v_cat_special, v_restaurant_id, 'special', 5, true);

    -- Insert Menu Items
    INSERT INTO menu_items (restaurant_id, category_id, name, description, price, is_veg, spice_level, has_customisation, stock_qty, is_available) VALUES
    (v_restaurant_id, v_cat_appetizer, 'Paneer Tikka', 'Marinated cottage cheese cooked in tandoor', 250.00, true, 'Medium', false, 50, true),
    (v_restaurant_id, v_cat_appetizer, 'Chicken Tikka', 'Spicy tandoori chicken pieces', 350.00, false, 'Hot', false, 30, true),
    
    (v_restaurant_id, v_cat_main, 'Butter Chicken', 'Classic creamy tomato gravy with tender chicken', 450.00, false, 'Mild', true, 40, true),
    (v_restaurant_id, v_cat_main, 'Dal Makhani', 'Slow cooked black lentils with cream and butter', 300.00, true, 'Mild', false, 100, true),
    (v_restaurant_id, v_cat_main, 'Garlic Naan', 'Freshly baked flatbread with garlic butter', 80.00, true, 'None', false, 200, true),
    
    (v_restaurant_id, v_cat_dessert, 'Gulab Jamun', 'Sweet milk dumplings in rose syrup', 150.00, true, 'None', false, 50, true),
    (v_restaurant_id, v_cat_dessert, 'Rasmalai', 'Soft cheese patties in sweet milk', 180.00, true, 'None', false, 40, true),
    
    (v_restaurant_id, v_cat_beverage, 'Mango Lassi', 'Sweet yogurt drink with mango pulp', 120.00, true, 'None', false, 60, true),
    (v_restaurant_id, v_cat_beverage, 'Fresh Lime Soda', 'Refreshing lime drink (Sweet or Salted)', 90.00, true, 'None', true, 100, true),
    
    (v_restaurant_id, v_cat_special, 'Chef''s Special Biryani', 'Aromatic rice cooked with exotic spices and meat', 550.00, false, 'Hot', true, 20, true);

END $$;
