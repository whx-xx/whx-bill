import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Card, DatePicker, Row, Col, Select, Space } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import dayjs from 'dayjs'
import ReactECharts from 'echarts-for-react'
import { defaultMonth, getCategoryBreakdown, getTrend } from '../api/modules'

export function StatsPage() {
  const [month, setMonth] = useState(defaultMonth())
  const [type, setType] = useState<'expense' | 'income'>('expense')
  const start = dayjs(`${month}-01`).startOf('month').format('YYYY-MM-DD')
  const end = dayjs(`${month}-01`).endOf('month').format('YYYY-MM-DD')

  const trendQuery = useQuery({
    queryKey: ['trend', start, end],
    queryFn: () => getTrend(start, end),
  })
  const breakdownQuery = useQuery({
    queryKey: ['breakdown', month, type],
    queryFn: () => getCategoryBreakdown(month, type),
  })

  return (
    <>
      <Card style={{ marginBottom: 16 }}>
        <Space>
          <DatePicker locale={zhCN.DatePicker} picker="month" value={dayjs(month)} onChange={(v) => setMonth(v ? v.format('YYYY-MM') : defaultMonth())} />
          <Select
            value={type}
            style={{ width: 120 }}
            options={[
              { value: 'expense', label: '支出' },
              { value: 'income', label: '收入' },
            ]}
            onChange={setType}
          />
        </Space>
      </Card>

      <Row gutter={16}>
        <Col span={14}>
          <Card title="收支趋势">
            <ReactECharts
              style={{ height: 320 }}
              option={{
                tooltip: { trigger: 'axis' },
                legend: { data: ['收入', '支出'] },
                xAxis: { type: 'category', data: (trendQuery.data ?? []).map((x) => x.date) },
                yAxis: { type: 'value' },
                series: [
                  { name: '收入', type: 'line', data: (trendQuery.data ?? []).map((x) => x.income), smooth: true },
                  { name: '支出', type: 'line', data: (trendQuery.data ?? []).map((x) => x.expense), smooth: true },
                ],
              }}
            />
          </Card>
        </Col>
        <Col span={10}>
          <Card title="分类占比">
            <ReactECharts
              style={{ height: 320 }}
              option={{
                tooltip: { trigger: 'item' },
                series: [
                  {
                    name: '分类金额',
                    type: 'pie',
                    radius: ['42%', '68%'],
                    data: (breakdownQuery.data ?? []).map((x) => ({ name: x.categoryName, value: x.amount })),
                  },
                ],
              }}
            />
          </Card>
        </Col>
      </Row>
    </>
  )
}
