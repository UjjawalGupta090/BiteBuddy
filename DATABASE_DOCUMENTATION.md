# BiteBuddy CRM & Tableside PWA - Database Schema & API Flow Documentation

This document provides a comprehensive technical overview of the BiteBuddy PostgreSQL database architecture. It details the purpose, schema fields, relationships, and data lifecycles of all tables, showing how they drive the program execution flow across the tableside customer PWA, the kitchen display system (KDS), and the admin panel operations command center.

---

## 1. Database Architecture & ERD Diagram

BiteBuddy leverages **PostgreSQL** as its core database engine, utilizing **Prisma ORM** for standard application schemas alongside direct raw SQL connections (via node-postgres `pg` Pool) for performance-critical aggregation queries, real-time sync adapters, and automated transaction archives.

### Entity-Relationship Diagram (ERD)

The following Mermaid diagram visualizes the primary relationships between tables:

```mermaid
erDiagram
    restaurants ||--o{ branches : "owns"
    restaurants ||--o{ customers : "manages"
    restaurants ||--o{ menu_categories : "defines"
    restaurants ||--o{ menu_items : "contains"
    restaurants ||--o{ orders : "processes"
    
    branches ||--o{ tables : "has"
    tables ||--o{ orders : "places"
    tables ||--o{ reservations : "holds"
    
    menu_categories ||--o{ menu_items : "groups"
    menu_items ||--o{ customisation_groups : "defines"
    customisation_groups ||--o{ customisation_options : "contains"
    menu_items ||--o{ order_items : "ordered-in"
    
    table_sessions ||--o{ session_members : "comprises"
    table_sessions ||--o{ orders : "tracks"
    session_members ||--o{ orders : "orders-via"
    
    orders ||--o{ order_items : "contains"
    orders ||--o{ payments : "paid-by"
    orders ||--o{ reviews : "reviewed-in"
    orders ||--o1 reservations : "relates-to"
    
    order_history ||--o{ order_item_history : "archives"
```

---

## 2. Table-by-Table Technical Specifications

Below is an alphabetical reference of all tables managed by the BiteBuddy application.

### 2.1 `audit_log`
* **Purpose**: Tracks structural mutations, administrative actions, and data changes for security compliance and debugging.
* **Key Fields**:
  - `id` (UUID, PK): Unique audit entry identifier.
  - `restaurant_id` (UUID, FK): Scopes logs to a specific restaurant tenant.
  - `actor_id` (UUID): Identifies the staff member or customer initiating the action.
  - `action` (VarChar): Action type (e.g. `CREATE_ORDER`, `APPLY_DISCOUNT`, `MERGE_CUSTOMER`).
  - `entity_type` (VarChar): Target resource type (e.g. `orders`, `customers`).
  - `old_values` / `new_values` (JSONB): Before/after snapshots of the data.

### 2.2 `branches`
* **Purpose**: Models physical branch divisions under a parent restaurant brand.
* **Key Fields**:
  - `id` (UUID, PK): Unique branch identifier.
  - `restaurant_id` (UUID, FK): Binds the branch to the parent restaurant.
  - `branch_code` (VarChar, Unique): Short code used for routing (e.g. `BLR-01`).
  - `name` / `city` / `phone` (VarChar): Core location details.

### 2.3 `customer_merge_history`
* **Purpose**: Records customer de-duplication merges executed by CRM administrators, preserving the history of merged records.
* **Key Fields**:
  - `id` (UUID, PK): Unique log entry.
  - `master_customer_id` (UUID, FK): Target master customer record.
  - `merged_customer_id` (UUID): Source customer record that was absorbed.
  - `merged_customer_data` (JSONB): Complete data backup of the absorbed customer.

### 2.4 `customers`
* **Purpose**: The primary CRM repository for guest accounts, profiling parameters, spend metrics, and marketing tiers.
* **Key Fields**:
  - `id` (UUID, PK): Unique customer identifier.
  - `customer_number` (VarChar, Unique): Human-readable CRM number.
  - `full_name` / `email` / `mobile` (VarChar): Personal contact points.
  - `customer_tier` (VarChar): Loyalty tier classification (`Standard`, `Silver`, `Gold`, `Platinum`).
  - `visit_count` (Int) / `total_spend_amount` (Decimal) / `average_bill_amount` (Decimal): Real-time aggregated financial analytics used for targeting.

### 2.5 `customisation_groups`
* **Purpose**: Defines customization group headers for specific dishes (e.g., "Add extra toppings").
* **Key Fields**:
  - `id` (UUID, PK): Unique customization group identifier.
  - `menu_item_id` (UUID, FK): Binds the customization group to a specific menu dish.
  - `group_name` (VarChar): Descriptive header (e.g., `Toppings`, `Sauces`).
  - `type` (VarChar): Selector input constraint (`single` vs `multiple`).
  - `is_required` (Boolean): Force customization selection before cart insertion.

### 2.6 `customisation_options`
* **Purpose**: Holds individual options within a customization group.
* **Key Fields**:
  - `id` (UUID, PK): Unique option identifier.
  - `group_id` (UUID, FK): Binds option to parent customization group.
  - `label` (VarChar): Descriptive choice name (e.g., `Extra Cheese`, `Mushroom`).
  - `price_delta` (Decimal): Upcharge added to base dish price when selected.

### 2.7 `item_pairings`
* **Purpose**: Models recommendation pairings ("Frequently Ordered Together") shown in the tableside menu interface.
* **Key Fields**:
  - `id` (UUID, PK): Unique pairing identifier.
  - `item_id` (UUID, FK): Source menu item.
  - `paired_item_id` (UUID, FK): Recommended menu item.

### 2.8 `item_reviews`
* **Purpose**: Links overall review scores to specific items ordered in a dining ticket.
* **Key Fields**:
  - `id` (UUID, PK): Unique link record.
  - `review_id` (UUID, FK): Parent review reference.
  - `menu_item_id` (UUID, FK): Reference to reviewed dish.
  - `stars` (Decimal): Rated score (1.0 to 5.0).
  - `comment` (Text): Specific text review.

### 2.9 `legacy_data_staging`
* **Purpose**: Staging environment utilized by import utilities to normalize massive excel CRM datasets before inserting them into active production tables.
* **Key Fields**:
  - `id` (UUID, PK): Staging identifier.
  - `customer_name` / `mobile` / `email` (VarChar): Unsanitized contact inputs.
  - `is_processed` (Boolean): Marks if staging row has successfully been validated and loaded into `customers`.
  - `processing_errors` (Text[]): Aggregated linting errors found during staging inspection.

### 2.10 `menu_categories`
* **Purpose**: Structural taxonomy categories for menu layout classification (e.g., "Appetizers", "Main Course", "Beverages").
* **Key Fields**:
  - `id` (UUID, PK): Unique category identifier.
  - `name` (VarChar): Name of the category.
  - `display_order` (Int): Sorting preference weight on client menus.

### 2.11 `menu_items`
* **Purpose**: The master ingredient, pricing, dietary metadata, and listing database for all restaurant dishes. 
* **Key Fields**:
  - `id` (UUID, PK): Unique dish identifier.
  - `category_id` (UUID, FK): Binds dish to its taxonomy category.
  - `name` (VarChar): Name of the dish.
  - `price` (Decimal): Base selling price of the dish.
  - `ingredients` / `allergens` (Text[]): Metadata parsed during customer allergies scans.
  - `is_veg` / `is_vegan` (Boolean): Fast dietary search filters.
  - `is_available` (Boolean): Real-time menu stock/availability flag.

### 2.12 `migration_log`
* **Purpose**: Logs batches, processing times, and counts for CRM imports.
* **Key Fields**:
  - `id` (UUID, PK): Unique log entry.
  - `migration_batch` / `migration_type` (VarChar): Identifies migration batch tags.
  - `total_records` / `successful_records` / `failed_records` (Int): Analytical run counts.

### 2.13 `notifications`
* **Purpose**: System-wide notifications pushed to administrative portals or guest dashboards.
* **Key Fields**:
  - `id` (UUID, PK): Unique notification identifier.
  - `recipient_id` (UUID): Optional recipient ID.
  - `type` / `title` / `message` (VarChar/Text): UI display elements.
  - `severity` (VarChar): `info`, `warning`, `critical` (triggers slide-in toasts).

### 2.14 `orders`
* **Purpose**: Tracks active transaction tickets, table mappings, discount states, and current kitchen statuses.
* **Key Fields**:
  - `id` (UUID, PK): Unique order identifier.
  - `table_id` (UUID, FK): Physical tableside placement.
  - `session_id` (UUID, FK): Links transaction to the active table session.
  - `order_number` (VarChar, Unique): Auto-incremented transaction number.
  - `order_type` (VarChar): `dine_in`, `takeaway`, `delivery`.
  - `status` (VarChar): Live kitchen KDS state (`received`, `confirmed`, `preparing`, `ready`, `served`).
  - `subtotal_amount` (Decimal): Aggregated sum of order item raw lines.
  - `discount_percent` (Decimal): Dynamic discount rate applied by administrators.
  - `total_amount` (Decimal): Final bill value after subtracting complimentary discount percentages:
    $$\text{total\_amount} = \text{subtotal\_amount} \times \left(1 - \frac{\text{discount\_percent}}{100}\right)$$
  - `payment_status` (VarChar): Active ticket state (`pending`, `completed`).

### 2.15 `order_items`
* **Purpose**: Links placed orders to specific dishes, quantities, and customized chef notes.
* **Key Fields**:
  - `id` (UUID, PK): Unique item placement reference.
  - `order_id` (UUID, FK): Binds line to its parent order header.
  - `menu_item_id` (UUID, FK): Binds line to the ordered dish.
  - `item_name` (VarChar): Snapshotted item name (preserves name changes).
  - `quantity` (Int): Ordered quantity.
  - `unit_price` / `line_total` (Decimal): Snapshotted pricing lines.
  - `customisations_json` (JSONB): Stringified custom configurations containing JSON attributes:
    ```json
    {
      "chef_note": "No onions",
      "allergens_note": "Peanut allergy",
      "spice_level": "medium",
      "portion_size": "regular",
      "add_ons": []
    }
    ```
  - `chef_note` (Text): Copy of user-typed preparation instruction.

### 2.16 `payments`
* **Purpose**: Stores transaction records and billing confirmation lines.
* **Key Fields**:
  - `id` (UUID, PK): Unique payment identifier.
  - `order_id` (UUID, FK): References target billed order.
  - `amount` (Decimal): Billed transaction value.
  - `method` (VarChar): Billed method (`cash`, `card`, `upi`).
  - `status` (VarChar): Billed state (`pending`, `completed`, `failed`).

### 2.17 `priority_events`
* **Purpose**: Used by the intelligent seating engine to resolve capacity conflicts when multiple high-value reservations request seats at the same table layout.
* **Key Fields**:
  - `id` (UUID, PK): Unique event reference.
  - `table_id` (UUID, FK): Targeted conflicting table.
  - `winning_reservation_id` (UUID, FK): Seating priority winner.
  - `losing_reservation_id` (UUID, FK): Seating priority loser.
  - `winner_fill_ratio` / `loser_fill_ratio` (Decimal): Analytical metrics compared to calculate priority optimization.

### 2.18 `reservations`
* **Purpose**: Tracks booked tables, party sizes, target schedules, and seating tokens.
* **Key Fields**:
  - `id` (UUID, PK): Unique reservation identifier.
  - `table_id` (UUID, FK): Reserved table.
  - `reservation_number` (VarChar, Unique): Human-readable confirmation number.
  - `booked_for` (Timestamp): Target booking time.
  - `session_token` (VarChar, Unique): Scannable check-in token.
  - `status` (VarChar): Booking state (`pending`, `seated`, `cancelled`).

### 2.19 `restaurant_tables` (and `tables`)
* **Purpose**: Represents physical tables inside the restaurant dining hall layout.
* **Key Fields**:
  - `id` (UUID, PK): Unique table identifier.
  - `table_number` (Int): Sequential table index mapped in the floor plan.
  - `capacity` (Int): Maximum diner seats supported.
  - `is_active` (Boolean): Flags physical table availability.

### 2.20 `restaurants`
* **Purpose**: Master restaurant brand profile.
* **Key Fields**:
  - `id` (UUID, PK): Master tenant ID.
  - `name` / `address` / `city` (VarChar): Master identity.

### 2.21 `session_members`
* **Purpose**: Represents an active customer seated within a digital dining session. Holds active shopping carts.
* **Key Fields**:
  - `id` (UUID, PK): Unique seat identifier.
  - `session_id` (UUID, FK): References parent digital table session.
  - `member_id` (VarChar, Unique): Seated user instance token.
  - `member_name` (VarChar): Nickname selected by guest.
  - `is_host` (Boolean): Flags if this seat was the session creator.
  - `active_cart` (JSONB): Temporary cart storage containing arrays of pending selections.

### 2.22 `table_sessions`
* **Purpose**: Digital orchestrator for collaborative guest groups. Consolidates multi-user sessions seated at a table.
* **Key Fields**:
  - `id` (UUID, PK): Unique session identifier.
  - `session_code` (VarChar, Unique): Short 6-character group entry code (e.g. `TBL-E06BE5`).
  - `table_number` (Int): Seated physical table number.
  - `status` (VarChar): Session state (`active`, `completed`).
  - `expires_at` (Timestamp): Active time limit before digital session timeout (default 4 hours).

### 2.23 `waiting_queue`
* **Purpose**: Represents entries inside the virtual customer waitlist (lobby).
* **Key Fields**:
  - `id` (UUID, PK): Unique waitlist entry.
  - `guest_name` / `phone_number` (VarChar): Identity indicators.
  - `party_size` (Int): Diner seating size.
  - `status` (VarChar): Position state (`waiting`, `notified`, `seated`, `cancelled`).

### 2.24 `order_history` & `order_item_history`
* **Purpose**: Dynamic structural replicas of active order/item tables. Standard completed orders are archived here automatically to reduce indices sizes on primary transactional tables.

---

## 3. Operational API Flows & Lifecycle Walkthroughs

The diagram below demonstrates how data moves across these tables during typical restaurant operations:

```
[ Diner Lobby Check-in ] ────> writes to ────> waiting_queue
                                                    │
                                             (Allocates Table)
                                                    │
                                                    ▼
[ Seating / Session Start ] ──> writes to ────> table_sessions & session_members
                                                    │
                                             (Seated Diner Cart)
                                                    │
                                                    ▼
[ Placed Orders ] ────────────> writes to ────> orders & order_items
                                                    │
                                             (Pushed to Chef KDS)
                                                    │
                                                    ▼
[ Checkout / Billing ] ───────> writes to ────> payments & updates table_sessions (completed)
                                                    │
                                            (Auto-Archive Job)
                                                    │
                                                    ▼
[ Operational History ] ──────> archives to ──> order_history & order_item_history
```

---

### Flow 3.1: Seating, Queue Check-in, & digital Group Session
1. **Waitlist Entry**: Customer registers in PWA Lobby (`/lobby`), inserting an entry in `waiting_queue` with status `'waiting'`.
2. **Table Allocation**: When a table is assigned, the guest's record in `waiting_queue` is updated to `'seated'`, and a new digital session is initialized in `table_sessions` with `status = 'active'` and a unique `session_code` (e.g. `TBL-75B92C`).
3. **Seating Seats**: The guest is registered as the "Host" inside `session_members` (`is_host = true`) with a blank JSON cart `active_cart = '[]'`. Subsequent diners scan the QR code to join this session, inserting rows into `session_members` linked by the parent `session_id`.

---

### Flow 3.2: Menu Selection, tableside Cart, & KDS Operations
1. **Reading Menu**: PWAs query `menu_categories` and `menu_items` matching `is_available = true` to render the interactive list.
2. **Buffering Selections**: Tapping custom details (Chef Notes or Allergens) caches selections inside `session_members.active_cart` on the server in real-time.
3. **Placing Dining Order**:
   - Tapping "Send to Kitchen" constructs a POST request to `/orders`.
   - The controller inserts a new row in `orders` (`status = 'received'`, linked to the current table's active `session_id`).
   - Line items are mapped and written in `order_items`, with user-entered custom notes stringified in `customisations_json` (including `chef_note` and `allergens_note`).
   - `session_members.active_cart` is cleared to `'[]'`.
4. **Kitchen Operations (KDS)**:
   - The Chef KDS dashboard polling cycle picks up the new active orders matching `orders.status IN ('received', 'confirmed', 'preparing')`.
   - The UI parses the `customisations_json` field, displaying independent warning boxes for **Chef Notes** and pulsing red **Allergy Alerts**.
   - As chefs click actions (Confirm -> Prepare -> Ready -> Served), the endpoint `/orders/:id/status` updates the database record. These changes are broadcast to the tableside diner PWA via real-time hooks.

---

### Flow 3.3: Variable complimentary Discounts, payments, & archiving
1. **Checkout Calculation**: When diner requests checkout, the payment page reads the total amount by fetching all orders linked to the active `session_id`.
2. **Applying Discounts**:
   - The admin panel displays active orders. A manager can apply a custom complimentary discount (e.g. `20%`).
   - This sends a PATCH request to `/orders/:id/status`, updating `discount_percent = 20.00` and recalculating `total_amount` using the raw SQL database schema.
3. **Bill Payment**:
   - The checkout page initiates payment.
   - Binds payment transaction lines inside the `payments` table (`status = 'completed'`).
   - Updates target orders to `payment_status = 'completed'`.
   - Updates `table_sessions.status = 'completed'` and releases the physical table capacity state back to `'available'`.
4. **Automated Transaction Archiving**:
   - Serving or completing a standalone order automatically triggers a database transaction.
   - Copy order row parameters from `orders` into `order_history`.
   - Copy related order item lines from `order_items` into `order_item_history`.
   - Safely deletes historical rows from the primary transactional tables (`orders`/`order_items`), ensuring database searches and indexes remain lightning fast.
