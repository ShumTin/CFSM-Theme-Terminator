export type Lane = 'ct' | 'cu' | 'cm' | 'bd' | 'node_1' | 'node_2' | 'node_3' | 'node_4'
export type Measurement = number | null | false
export type WindowPoint = { ts: number } & Partial<Record<Lane, Measurement>>
export type Hours = 0.167 | 0.5 | 1 | 6 | 12 | 24 | 48 | 96 | 168
export interface Station { lat:number; lon:number }
export interface Preferences {
  theme: 'light' | 'dark'
  projection: 'globe' | 'map'
  auto_rotate: boolean
  labels: 'auto' | 'all' | 'off'
  ping_layout: 'auto' | 'rows' | 'grid'
  ping_style: 'blocks' | 'compact' | 'chart'
  ping_probes: string
}
export interface DiskIO {
  read_bps?: number
  write_bps?: number
  read_iops?: number
  write_iops?: number
  util?: number
  await_ms?: number
}
export interface GPU { id: string | number; name: string; info: number | null }
export interface Metrics extends Partial<Record<`ping_${Lane}` | `loss_${Lane}`, Measurement>> {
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
export interface Samples {
  serverId: string
  reportTs?: number
  samples: {ts: number; data?: Metrics; payload?: Metrics; metrics?: Metrics}[]
}
export interface SiteConfig {
  version?: string
  site_title?: string
  preferred_theme?: 'dark' | 'light' | 'auto'
  default_language?: 'zh' | 'zh-TW' | 'en' | 'ja' | 'id' | 'fr' | 'es' | 'auto'
  is_public: boolean
  authorization?: boolean
  frontend_ws_timeout_minutes?: number
  theme_options?: Record<string, unknown>
  turnstile_enabled: boolean
  turnstile_site_key?: string
  turnstile_verified?: string
}
export interface Snapshot {
  servers: Server[]
  latestReportUpdates?: Samples[]
  stats: {total:number; online:number; offline:number; globalNetRx?:number; globalNetTx?:number}
  sysConfig: { show_three_net_details?:boolean; show_price?:boolean; show_expire?:boolean; show_tf?:boolean; latency_window?: { hours: number; points: number } }
}
