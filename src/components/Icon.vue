<script>
import { h } from 'vue'
import {
  ArrowDown, ArrowDownUp, ArrowLeft, ArrowUp, CalendarClock, Check,
  ChevronDown, ChevronRight, ChevronsUpDown, CircleAlert, Coins, Cpu, Database, Gauge, Globe,
  GripVertical, HardDrive, LayoutGrid, List, ListClock, LocateFixed, LogIn, Map, MemoryStick,
  Minus, Moon, Network, Plus, RotateCcw, Search, Settings2, Sun, Wallet, X,
  Layers, Waypoints, Server, UserRound, Clock, MapPin, Monitor, Shield, Smartphone
} from 'lucide'

const icons = {
  ArrowDown, ArrowDownUp, ArrowLeft, ArrowUp, CalendarClock, Check,
  ChevronDown, ChevronRight, ChevronsUpDown, CircleAlert, Coins, Cpu, Database, Gauge, Globe,
  GripVertical, HardDrive, LayoutGrid, List, ListClock, LocateFixed, LogIn, Map, MemoryStick,
  Minus, Moon, Network, Plus, RotateCcw, Search, Settings2, Sun, Wallet, X,
  Layers, Waypoints, Server, UserRound, Clock, MapPin, Monitor, Shield, Smartphone
}

export default {
  props: { name: { type: String, required: true } },
  setup(props) {
    return () => h('svg', {
      viewBox: '0 0 24 24', width: 16, height: 16, fill: 'none', stroke: 'currentColor',
      'stroke-width': 1.7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': true
    }, icons[props.name].map(([tag, attrs]) => h(tag, attrs)))
  }
}
</script>
