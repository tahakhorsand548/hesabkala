export type UnitType = 'count' | 'pack' | 'carton';

export type PermissionKey =
  | 'dashboard'
  | 'accounting'
  | 'pos'
  | 'inventory'
  | 'expiry'
  | 'purchases'
  | 'sales'
  | 'customers'
  | 'suppliers'
  | 'cheques'
  | 'barcodes'
  | 'invoice_templates'
  | 'waste'
  | 'categories'
  | 'units'
  | 'stocktakes'
  | 'expenses'
  | 'accounts'
  | 'fiscal_years'
  | 'settings'
  | 'users';

export const ALL_PERMISSIONS: PermissionKey[] = [
  'dashboard',
  'accounting',
  'expenses',
  'accounts',
  'fiscal_years',
  'pos',
  'inventory',
  'categories',
  'units',
  'stocktakes',
  'expiry',
  'purchases',
  'sales',
  'customers',
  'suppliers',
  'cheques',
  'barcodes',
  'invoice_templates',
  'waste',
  'settings',
  'users',
];

export const PERMISSION_LABELS: Record<PermissionKey, string> = {
  dashboard: 'داشبورد',
  accounting: 'حسابداری و سود و زیان',
  expenses: 'هزینه‌ها و درآمدها',
  accounts: 'صندوق و بانک‌ها',
  fiscal_years: 'سال مالی',
  pos: 'صندوق فروش',
  inventory: 'موجودی و کالاها',
  categories: 'دسته‌بندی کالاها',
  units: 'واحدهای اندازه‌گیری',
  stocktakes: 'انبارگردانی',
  expiry: 'هشدار انقضا',
  purchases: 'خرید / ورود کالا',
  sales: 'فاکتورهای فروش',
  customers: 'مشتریان',
  suppliers: 'تأمین‌کنندگان',
  cheques: 'چک‌ها',
  barcodes: 'چاپ بارکد',
  invoice_templates: 'قالب فاکتور',
  waste: 'ضایعات و کاردکس',
  settings: 'تنظیمات و پشتیبان',
  users: 'کاربران و دسترسی‌ها',
};

export interface AuthUser {
  id: number;
  username: string;
  full_name: string;
  is_admin: boolean;
  is_active: boolean;
  permissions: PermissionKey[];
  allowed_categories: string[]; // empty = all categories allowed
  created_at: string;
}

export interface ProductUnit {
  id?: number;
  product_id?: number;
  unit_type: UnitType;
  label: string;
  multiplier: number;
}

export interface Batch {
  id: number;
  product_id: number;
  batch_number: number;
  purchase_invoice_id: number | null;
  buy_price: number;
  sell_price: number;
  expiry_date: string | null;
  initial_qty: number;
  remaining_qty: number;
  entry_date: string;
  barcode: string;
  note: string;
  created_at: string;
  product_name?: string;
  product_sku?: string;
  category?: string;
  min_stock?: number;
}

export interface ProductWithBatches {
  id: number;
  name: string;
  category: string;
  sku: string;
  min_stock: number;
  is_active: number;
  note: string;
  deleted_at: string | null;
  created_at: string;
  units: ProductUnit[];
  batches: Batch[];
  total_qty: number;
  pack_multiplier: number | null;
  carton_multiplier: number | null;
  inventory_value: number;
  min_sell_price: number | null;
  max_sell_price: number | null;
  has_multiple_prices: boolean;
  nearest_expiry: string | null;
}

export interface Customer {
  id: number;
  name: string;
  shop_name: string;
  phone: string;
  address: string;
  credit_limit: number;
  note: string;
  created_at: string;
  pending_cheques_total?: number;
  bounced_cheques_count?: number;
  available_credit?: number;
  total_purchases?: number;
  invoice_count?: number;
}

export interface Supplier {
  id: number;
  name: string;
  contact_name: string;
  phone: string;
  address: string;
  credit_limit: number;
  note: string;
  created_at: string;
  pending_cheques_total?: number;
  available_credit?: number;
  total_purchases?: number;
  invoice_count?: number;
}

export type ChequeType = 'received' | 'paid';
export type ChequeStatus = 'pending' | 'cleared' | 'bounced';

export interface Cheque {
  id: number;
  type: ChequeType;
  customer_id: number | null;
  supplier_id: number | null;
  party_name: string;
  sales_invoice_id: number | null;
  purchase_invoice_id: number | null;
  reference_invoice_no: string;
  amount: number;
  cheque_number: string;
  bank_name: string;
  issue_date: string;
  due_date: string;
  status: ChequeStatus;
  note: string;
  created_at: string;
  customer_name?: string;
  customer_phone?: string;
  customer_shop_name?: string;
  supplier_name?: string;
  invoice_number?: string;
  purchase_invoice_number?: string;
}

export interface PaymentInput {
  method: 'cash' | 'card' | 'cheque';
  amount: number;
  cheque?: {
    cheque_number: string;
    bank_name: string;
    issue_date: string;
    due_date: string;
    note?: string;
  };
}

export interface SaleItemDetail {
  id: number;
  sales_invoice_id: number;
  product_id: number;
  batch_id: number;
  product_name: string;
  batch_number: number;
  batch_barcode: string;
  expiry_date: string | null;
  qty: number;
  returned_qty: number;
  unit_price: number;
  default_sell_price: number;
  buy_price_snapshot: number;
  discount_amount: number;
  line_total: number;
  line_profit: number;
}

export interface PaymentRecord {
  id: number;
  sales_invoice_id: number;
  method: 'cash' | 'card' | 'cheque';
  amount: number;
  cheque_id: number | null;
  created_at: string;
}

export interface SalesInvoice {
  id: number;
  invoice_number: string;
  customer_id: number | null;
  customer_display_name: string;
  customer_phone: string | null;
  customer_shop_name: string | null;
  sale_date: string;
  subtotal: number;
  item_discount_total: number;
  invoice_discount: number;
  total_amount: number;
  total_cost: number;
  gross_profit: number;
  status: 'active' | 'voided';
  void_reason: string | null;
  note: string;
  created_at: string;
  items?: SaleItemDetail[];
  payments?: PaymentRecord[];
  product_names?: string;
}

export interface PurchaseInvoice {
  id: number;
  invoice_number: string;
  supplier_id: number | null;
  supplier_name: string;
  supplier_invoice_no: string;
  purchase_date: string;
  total_amount: number;
  note: string;
  created_at: string;
  item_count?: number;
  product_names?: string;
  items?: Array<{
    id: number;
    product_id: number;
    product_name: string;
    batch_id: number;
    batch_number: number;
    batch_barcode: string;
    qty: number;
    remaining_qty: number;
    buy_price: number;
    sell_price: number;
    expiry_date: string | null;
    returned_qty: number;
    line_total: number;
  }>;
}

export interface StockMovement {
  id: number;
  product_id: number;
  batch_id: number;
  type: 'purchase' | 'sale' | 'sale_return' | 'sale_void' | 'purchase_return' | 'adjustment' | 'waste';
  qty_change: number;
  qty_after: number;
  ref_type: string | null;
  ref_id: number | null;
  reason: string;
  created_at: string;
  product_name?: string;
  batch_number?: number;
  batch_barcode?: string;
}

export interface WasteRecord {
  id: number;
  product_id: number;
  batch_id: number;
  qty: number;
  unit_cost: number;
  total_loss: number;
  reason: string;
  waste_date: string;
  created_at: string;
  product_name?: string;
  batch_number?: number;
  batch_barcode?: string;
}

export interface InvoiceTemplateConfig {
  showLogo: boolean;
  storeName: string;
  storeSlogan?: string;
  storePhone: string;
  storeAddress: string;
  storeTaxId?: string;
  logoDataUrl?: string;
  footerText: string;
  footerNote2?: string;
  fontSizePx: number;
  paperType: 'thermal80' | 'thermal58' | 'a5' | 'a4' | 'custom';
  paperWidthMm: number;
  paperHeightMm: number | null;
  paddingMm: number;
  headerStyle?: 'centered' | 'split' | 'boxed';
  borderStyle?: 'dashed' | 'solid' | 'none';
  accentColor?: string;
  fields: {
    invoiceNumber: boolean;
    jalaliDate: boolean;
    customerInfo: boolean;
    paymentBreakdown: boolean;
    rowIndex: boolean;
    productName: boolean;
    batchCode: boolean;
    qty: boolean;
    unitPrice: boolean;
    discount: boolean;
    lineTotal: boolean;
    subtotalSummary: boolean;
    notes: boolean;
    signatureLine?: boolean;
    invoiceBarcode?: boolean;
  };
}

export interface InvoiceTemplate {
  id: number;
  name: string;
  is_default: number;
  config: InvoiceTemplateConfig;
  created_at: string;
}

export type LabelShape = 'rect' | 'rounded' | 'pill' | 'circle' | 'shelf';

export interface LabelTemplateConfig {
  shape?: LabelShape;
  labelWidthMm: number;
  labelHeightMm: number;
  columns: number;
  gapXMm: number;
  gapYMm: number;
  marginTopMm: number;
  marginRightMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
  pageWidthMm: number;
  pageHeightMm: number | null;
  fontSizePx: number;
  barcodeHeightPx: number;
  barWidth?: number; // 0.8 .. 2.4
  borderRadiusMm?: number;
  showBorder?: boolean;
  boldPrice?: boolean;
  showProductName: boolean;
  showBarcode: boolean;
  showBarcodeText: boolean;
  showSellPrice: boolean;
  showExpiryDate: boolean;
  showBatchNumber: boolean;
  storePrefix: string;
}

export interface LabelTemplate {
  id: number;
  name: string;
  is_default: number;
  config: LabelTemplateConfig;
  created_at: string;
}

export type ThemePresetId = 'emerald' | 'ocean' | 'ruby' | 'amber' | 'violet' | 'slate';

export interface AppSettings {
  store_name: string;
  store_phone: string;
  store_address: string;
  default_batch_strategy: 'fefo' | 'fifo' | 'lifo';
  allow_negative_stock: boolean;
  expiry_warning_days: number;
  good_margin_threshold: number;
  weak_margin_threshold: number;
  theme_color: ThemePresetId;
  color_mode: 'light' | 'dark';
  auto_backup_enabled?: boolean;
  auto_backup_interval_hours?: number;
  auto_backup_format?: 'json' | 'db';
  auto_backup_keep_count?: number;
  last_auto_backup_at?: string;
  default_printer_name?: string;
  default_print_paper?: 'thermal80' | 'thermal58' | 'a5' | 'a4';
}

export interface CategoryRecord {
  id: number;
  name: string;
  code: string;
  color: string;
  description: string;
  is_active: number;
  product_count: number;
  total_qty: number;
  created_at: string;
}

export interface UnitDefinition {
  id: number;
  name: string;
  symbol: string;
  default_multiplier: number;
  is_base: number;
  description: string;
  is_active: number;
  created_at: string;
}

export interface FiscalYear {
  id: number;
  title: string;
  start_date: string;
  end_date: string;
  is_active: number;
  is_closed: number;
  opening_cash: number;
  opening_inventory_value: number;
  closed_summary_json: string;
  note: string;
  created_at: string;
}

export interface CashAccount {
  id: number;
  name: string;
  type: 'cash' | 'bank' | 'pos';
  bank_name: string;
  account_number: string;
  opening_balance: number;
  current_balance: number;
  is_active: number;
  note: string;
  created_at: string;
}

export interface AccountTransfer {
  id: number;
  from_account_id: number;
  to_account_id: number;
  from_name: string;
  to_name: string;
  amount: number;
  transfer_date: string;
  note: string;
  created_at: string;
}

export interface ExpenseRecord {
  id: number;
  type: 'expense' | 'income';
  category: string;
  title: string;
  amount: number;
  payment_method: 'cash' | 'card' | 'bank';
  account_id: number | null;
  account_name?: string;
  expense_date: string;
  fiscal_year_id: number | null;
  note: string;
  created_at: string;
}

export interface StocktakeItem {
  id: number;
  stocktake_id: number;
  product_id: number;
  batch_id: number;
  product_name: string;
  category: string;
  batch_number: number;
  batch_barcode: string;
  buy_price: number;
  system_qty: number;
  counted_qty: number;
  diff_qty: number;
  diff_value: number;
}

export interface StocktakeSession {
  id: number;
  code: string;
  title: string;
  category_filter: string;
  status: 'draft' | 'applied';
  stocktake_date: string;
  note: string;
  total_discrepancy_value: number;
  items_count: number;
  created_at: string;
  applied_at: string | null;
  items?: StocktakeItem[];
}

export interface SavedBackupFile {
  filename: string;
  format: 'sqlite' | 'manifest-json';
  size_bytes: number;
  created_at: string;
  checksum_sha256: string;
}

export interface BackupLog {
  id: number;
  filename: string;
  format: 'sqlite' | 'manifest-json';
  size_bytes: number;
  checksum_sha256: string;
  row_summary_json: string;
  note: string;
  created_at: string;
}

export interface DashboardData {
  range: { from: string; to: string };
  summary: {
    total_sales: number;
    gross_profit: number;
    total_waste_loss: number;
    total_expenses?: number;
    total_other_income?: number;
    net_profit: number;
    total_purchases: number;
    invoice_count: number;
    avg_invoice: number;
    inventory_value: number;
    total_items_in_stock: number;
  };
  product_profits: Array<{
    product_id: number;
    product_name: string;
    sku: string;
    category: string;
    qty_sold: number;
    avg_sell_price: number;
    avg_buy_price: number;
    profit_per_unit: number;
    sales_amount: number;
    cost_amount: number;
    discount_amount: number;
    profit: number;
    margin_percent: number;
    status: 'good' | 'normal' | 'weak';
  }>;
  batch_comparisons: Array<{
    product_id: number;
    product_name: string;
    batches: Array<{
      batch_id: number;
      batch_number: number;
      buy_price: number;
      default_sell_price: number;
      expiry_date: string | null;
      qty_sold: number;
      sales_amount: number;
      profit: number;
      avg_actual_price: number;
    }>;
  }>;
  top_customers: Array<{
    customer_id: number | null;
    display_name: string;
    shop_name: string;
    phone: string;
    invoice_count: number;
    total_spent: number;
  }>;
  cheque_summary: {
    received: { pending: number; cleared: number; bounced: number; due_this_week: number; overdue: number };
    paid: { pending: number; cleared: number; bounced: number; due_this_week: number; overdue: number };
  };
  due_cheques: {
    received: Cheque[];
    paid: Cheque[];
  };
  expiry_alerts: {
    expired: Array<Batch & { days_left: number; value_at_cost: number }>;
    within_30: Array<Batch & { days_left: number; value_at_cost: number }>;
    within_60: Array<Batch & { days_left: number; value_at_cost: number }>;
    within_90: Array<Batch & { days_left: number; value_at_cost: number }>;
    counts: { expired: number; d30: number; d60: number; d90: number };
    values: { expired: number; d30: number; d60: number; d90: number };
  };
  low_stock_alerts: Array<{
    product_id: number;
    product_name: string;
    category: string;
    total_qty: number;
    min_stock: number;
  }>;
  daily_series: Array<{
    date: string;
    jalali_label: string;
    sales: number;
    profit: number;
    invoices: number;
  }>;
  top_products_chart: Array<{
    name: string;
    qty: number;
    sales: number;
    profit: number;
  }>;
}
