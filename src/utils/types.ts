export type Lane = 'ct' | 'cu' | 'cm' | 'bd' | 'node_1' | 'node_2' | 'node_3' | 'node_4'
export type Measurement = number | null | false
type WindowPoint = { ts: number } & Partial<Record<Lane, Measurement>>
export interface ProbeLine {
  id: Lane
  name: string
  ping: Measurement
  loss: Measurement
  points: { ts: number; ping: Measurement; loss: Measurement }[]
}
export interface Station { lat:number; lon:number }
export interface Preferences {
  theme: 'light' | 'dark'
  slogan: string
  projection: 'globe' | 'map'
  auto_rotate: boolean
  labels: 'auto' | 'all' | 'off'
  ping_layout: 'auto' | 'rows' | 'grid'
  ping_style: 'blocks' | 'compact' | 'chart'
  ping_probes: string
}

// 保存的偏好还允许跟随站点颜色和设备默认标签模式。
export interface DisplayOptions extends Omit<Preferences, 'theme' | 'labels'> {
  theme: Preferences['theme'] | 'auto'
  font_style: 'theme' | 'system'
  labels: Preferences['labels'] | null
  hero_peak: 'cpu' | 'mem' | 'net'
  primary_currency: 'CNY' | 'USD'
  speed_unit: 'Mbps' | 'bytes'
  layout: 'cards' | 'list'
  show_summary: boolean
  show_globe: boolean
  show_groups: boolean
  show_toolbar: boolean
  show_price: boolean
  show_count: boolean
  show_peak: boolean
  show_month: boolean
  show_total: boolean
  show_spend: boolean
  show_value: boolean
  show_expiry: boolean
  show_ping: boolean
  show_visitor: boolean
}

export interface StoredTheme extends Partial<DisplayOptions> {
  custom_coordinates?: string | Record<string, unknown>
  hub_location?: string
}

interface DiskIO {
  read_bps?: number
  write_bps?: number
  read_iops?: number
  write_iops?: number
  util?: number
  await_ms?: number
}
interface GPU { id: string | number; name: string; info: number | null }
interface Metrics extends Partial<Record<`ping_${Lane}` | `loss_${Lane}`, Measurement>> {
  cpu?: number
  ram_total?: number
  ram_used?: number
  swap_total?: number
  swap_used?: number
  net_in_speed?: number
  net_out_speed?: number
  net_rx?: number
  net_tx?: number
  net_rx_monthly?: number
  net_tx_monthly?: number
  disk_total?: number
  disk_used?: number
  disk?: DiskIO
  gpu_info?: GPU[] | string
  cpu_info?: string
  cpu_cores?: number
  load_avg?: string
  processes?: number
  tcp_conn?: number
  udp_conn?: number
  boot_time?: number | string
  last_updated?: number
  timestamp?: number
  sample_timestamp?: number
}
export interface Server extends Metrics {
  id: string
  name: string
  server_group?: string
  tags?: string
  region?: string
  os?: string
  arch?: string
  kernel_version?: string
  ip_v4?: '1' | '0'
  ip_v6?: '1' | '0'
  auto_renewal?: '1' | '0'
  is_hidden?: '1' | '0'
  currency?: string
  price?: string
  billing_cycle?: string
  expire_date?: string
  traffic_limit?: string
  traffic_calc_type?: string
  reset_day?: number
  ping?: WindowPoint[]
  loss?: WindowPoint[]
}
// 列表和详情在接口数据上补充站点、状态和显示选项。
export interface ServerRow extends Server {
  key: string
  source: number
  origin: string
  server_group: string
  online: boolean
  sys: {
    show_expire?: boolean
    show_price?: boolean
    show_tf?: boolean
    latency_window?: { hours?: number }
  }
  windows?: Pick<ProbeLine, 'id' | 'points'>[]
}
export interface Samples {
  serverId: string
  reportTs?: number
  samples: {ts?: number; timestamp?: number; data?: Metrics; payload?: Metrics; metrics?: Metrics}[]
}
