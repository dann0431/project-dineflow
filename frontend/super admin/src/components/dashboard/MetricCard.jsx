export default function MetricCard({ item }) {
  return <div className="kpi-card" key={item.label}>
    <div className={`kpi-icon ${item.tone}`}>{item.icon}</div>
    <div className="kpi-label">{item.label}</div>
    <strong className="kpi-value">{item.value}</strong>
    <div className={`kpi-note ${item.trend}`}>{item.trend === 'up' ? '↗' : item.trend === 'alert' ? '•' : '—'} <span>{item.note}</span></div>
    <div className="kpi-spark"><span style={{ height: '32%' }} /><span style={{ height: '50%' }} /><span style={{ height: '42%' }} /><span style={{ height: '70%' }} /><span style={{ height: '60%' }} /><span style={{ height: '82%' }} /><span style={{ height: '100%' }} /></div>
  </div>;
}
