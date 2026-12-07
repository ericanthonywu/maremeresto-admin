export interface User {
  id: string
  name: string
  phone: string
  email?: string
  username?: string
  role: 'branch_admin' | 'owner'
  branch_id?: string
}

export interface BranchCredentials {
  branch_id: string
  branch_name: string
  branch_slug: string
  user_id?: string
  name: string
  username: string
  email: string
  phone: string
  has_password: boolean
  updated_at?: string
}

export interface UpdateBranchCredentialsInput {
  username: string
  password?: string
  name?: string
  email?: string
  phone?: string
}

export interface ChangePasswordInput {
  current_password: string
  new_password: string
}


export interface Branch {
  id: string
  slug: string
  name: string
  address: string
  phone: string
  latitude: number
  longitude: number
  gradient_theme: string
  icon: string
  facility_tags?: string[]
  rating: number
  is_open: boolean
  /** Derived server-side from is_open AND today's operating hours. */
  is_open_now: boolean
  today_hours?: string
  whatsapp_number?: string
}

export interface Category {
  id: string
  name: string
  slug: string
  emoji: string
  sort_order: number
}

export interface CategoryInput {
  name: string
  emoji: string
  sort_order: number
}

export interface GeocodeResult {
  label: string
  full_address: string
  latitude: number
  longitude: number
  postcode?: string
}

export interface OrderItem {
  id: string
  order_id: string
  menu_item_id?: string
  item_name: string
  item_price: number
  item_icon: string
  quantity: number
  notes?: string
  line_total: number
}

export type OrderStatus =
  | 'pending'
  | 'accepted'
  | 'preparing'
  | 'ready'
  | 'on_the_way'
  | 'picked_up'
  | 'delivered'
  | 'completed'
  | 'rejected'
  | 'cancelled'
  | 'refunded'

export interface Order {
  id: string
  order_number: string
  branch_id: string
  branch?: Branch
  order_type: 'delivery' | 'pickup' | 'scheduled'
  status: OrderStatus
  customer_name: string
  customer_phone: string
  delivery_address?: string
  delivery_notes?: string
  delivery_lat?: number
  delivery_lon?: number
  delivery_distance_km: number
  subtotal: number
  delivery_fee: number
  service_fee: number
  discount: number
  grand_total: number
  promo_code?: string
  scheduled_at?: string
  courier_company?: 'gojek' | 'grab' | string
  courier_type?: string
  courier_name?: string
  biteship_order_id?: string
  biteship_tracking_id?: string
  biteship_waybill_id?: string
  biteship_tracking_url?: string
  biteship_status?: string
  driver_name?: string
  driver_phone?: string
  driver_plate?: string
  driver_photo_url?: string
  courier_dispatched_at?: string
  acknowledged_at?: string
  rejection_reason?: string
  version: number
  items?: OrderItem[]
  payment?: {
    status: 'pending' | 'settlement' | 'expire' | 'cancel' | 'refund'
    payment_method: string
    amount: number
    paid_at?: string
    refund_amount: number
    refund_reason?: string
    refunded_at?: string
  }
  created_at: string
}

export interface MenuItem {
  id: string
  branch_id: string
  category_id: string
  category?: Category
  name: string
  description: string
  price: number
  icon: string
  icon_bg_class: string
  image_url?: string
  tag?: string
  is_available: boolean
  sort_order: number
  is_best_seller?: boolean
}

/** Payload for creating or updating a menu item from the admin form. */
export interface MenuItemInput {
  branch_id?: string
  category_id: string
  name: string
  description: string
  price: number
  icon: string
  icon_bg_class: string
  image_url: string
  tag: string
  is_available: boolean
  sort_order: number
  is_best_seller?: boolean
}

export interface BranchSettings {
  id: string
  branch_id: string
  operating_hours: OperatingHours
  max_delivery_radius_km: number
  base_delivery_fee_near: number
  base_delivery_fee_mid: number
  base_delivery_fee_far: number
  near_threshold_km: number
  mid_threshold_km: number
  service_fee: number
  min_order_amount: number
  free_delivery_threshold: number
  whatsapp_number: string
  description?: string
  halal_certificate_id: string
}

export interface DayHours {
  open: string
  close: string
}

export interface OperatingHours {
  weekday?: DayHours
  weekend?: DayHours
  [day: string]: DayHours | undefined
}

export type DashboardPeriod = 'today' | 'yesterday' | '7d' | '30d' | 'month'

export interface HourlySalesPoint {
  hour: string
  orders: number
  revenue: number
  net_sales?: number
}

export interface SalesSeriesPoint {
  label: string
  key: string
  orders: number
  revenue: number
  net_sales: number
}

export interface OrderTypeStat {
  orders: number
  revenue: number
  net_sales: number
}

export interface OrderTypeBreakdown {
  delivery: OrderTypeStat
  pickup: OrderTypeStat
  scheduled: OrderTypeStat
  scheduled_today: number
  scheduled_tomorrow: number
  scheduled_upcoming: number
}

export interface TopMenuItemStat {
  item_name: string
  quantity: number
  revenue: number
  orders_count: number
}

export interface DashboardRecentOrder {
  id: string
  order_number: string
  branch_id: string
  branch_name: string
  customer_name: string
  order_type: 'delivery' | 'pickup' | 'scheduled' | string
  status: OrderStatus
  grand_total: number
  scheduled_at?: string
  created_at: string
}

export interface BranchSalesPoint {
  branch_id: string
  branch_name: string
  branch_slug: string
  is_open: boolean
  is_open_now: boolean
  today_hours?: string
  orders: number
  revenue: number
  net_sales: number
  avg_order: number
  pending_orders: number
  cancelled_orders: number
  unavailable_menu_count: number
}

export interface ActiveQueueBreakdown {
  accepted: number
  preparing: number
  ready: number
  on_the_way: number
}

export interface DashboardStats {
  period: DashboardPeriod
  granularity: 'hourly' | 'daily'
  comparison_label: string
  from: string
  to: string
  total_orders: number
  total_revenue: number
  net_sales: number
  delivery_fee_total: number
  service_fee_total: number
  discount_total: number
  avg_order: number
  avg_net_order: number
  pending_orders: number
  active_queue?: ActiveQueueBreakdown
  unpaid_orders: number
  completed_orders: number
  cancelled_orders: number
  refunded_orders: number
  unavailable_menu_count: number
  /** null when there is no comparable previous period, rather than a fake figure. */
  orders_delta_pct: number | null
  revenue_delta_pct: number | null
  net_sales_delta_pct: number | null
  avg_order_delta_pct: number | null
  hourly: HourlySalesPoint[]
  series: SalesSeriesPoint[]
  order_types: OrderTypeBreakdown
  top_items: TopMenuItemStat[]
  recent_orders: DashboardRecentOrder[]
  branches?: BranchSalesPoint[]
}

export interface OrderItemFeedback {
  order_item_id: string
  menu_item_id?: string
  item_name: string
  rating: number
  reason?: string
}

export interface OrderFeedbackAdminItem {
  order_id: string
  order_number: string
  customer_name: string
  customer_phone: string
  branch_id: string
  branch_name: string
  branch_slug: string
  rating: number
  resto_rating?: number
  app_rating?: number
  resto_reason?: string
  app_reason?: string
  comment?: string
  items_feedback?: OrderItemFeedback[]
  created_at: string
  updated_at: string
}

export interface RatingCount {
  rating: number
  count: number
  percentage: number
}

export interface BranchRatingSummary {
  branch_id: string
  branch_name: string
  branch_slug: string
  total_reviews: number
  avg_overall_rating: number
  avg_resto_rating: number
  avg_app_rating: number
}

export interface MenuItemRatingSummary {
  item_name: string
  total_reviews: number
  avg_rating: number
  positive_count: number
  negative_count: number
  sample_reasons?: string[]
}

export interface CommonTagCount {
  tag: string
  count: number
  is_positive: boolean
}

export interface FeedbackAnalytics {
  total_reviews: number
  avg_overall_rating: number
  avg_resto_rating: number
  avg_app_rating: number
  satisfaction_rate: number
  positive_count: number
  constructive_count: number
  rating_breakdown: RatingCount[]
  branch_summaries: BranchRatingSummary[]
  top_menu_items: MenuItemRatingSummary[]
  needs_attention_items: MenuItemRatingSummary[]
  common_tags: CommonTagCount[]
}

export interface FeedbackListResponse {
  items: OrderFeedbackAdminItem[]
  total: number
  page: number
  limit: number
  total_pages: number
}

export interface FeedbackAISummaryResponse {
  configured: boolean
  model: string
  executive_summary: string
  detail_summary: string
  actionable_suggestions: string[]
  raw_analysis?: string
  generated_at: string
  error?: string
}
