import { useMemo, useState } from 'react'
import { Card, Col, DatePicker, Row, Statistic, Table } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import { useQuery } from '@tanstack/react-query'
import dayjs from 'dayjs'
import { defaultMonth, getOverview, getTransactions } from '../api/modules'

export function DashboardPage() {
  const [month, setMonth] = useState(defaultMonth())
  const monthStart = useMemo(() => dayjs(`${month}-01`).startOf('month').format('YYYY-MM-DDTHH:mm:ss'), [month])
  const monthEnd = useMemo(() => dayjs(`${month}-01`).endOf('month').format('YYYY-MM-DDTHH:mm:ss'), [month])

  const overviewQuery = useQuery({
    queryKey: ['overview', month],
    queryFn: () => getOverview(month),
  })
  const latestQuery = useQuery({
    queryKey: ['latest-transactions', month],
    queryFn: () =>
      getTransactions({
        page: 1,
        size: 8,
        from: monthStart,
        to: monthEnd,
      }),
  })

  const overview = overviewQuery.data

  return (
    <>
      <Card style={{ marginBottom: 16 }}>
        <DatePicker
          locale={zhCN.DatePicker}
          picker="month"
          value={dayjs(month)}
          onChange={(v) => setMonth(v ? v.format('YYYY-MM') : defaultMonth())}
        />
      </Card>
      <Row gutter={16}>
        <Col span={8}>
          <Card>
            <Statistic title="本月收入" value={overview?.incomeTotal ?? 0} precision={2} />
          </Card>
        </Col>
        <Col span={8}>
          <Card>
            <Statistic title="本月支出" value={overview?.expenseTotal ?? 0} precision={2} />
          </Card>
        </Col>
        <Col span={8}>
          <Card>
            <Statistic title="本月结余" value={overview?.balance ?? 0} precision={2} />
          </Card>
        </Col>
      </Row>
      <Card title="最近流水" style={{ marginTop: 16 }}>
        <Table
          rowKey="id"
          pagination={false}
          loading={latestQuery.isLoading}
          dataSource={latestQuery.data?.records ?? []}
          columns={[
            { title: '时间', dataIndex: 'occurTime' },
            { title: '类型', dataIndex: 'type' },
            { title: '金额', dataIndex: 'amount' },
            { title: '备注', dataIndex: 'note' },
          ]}
        />
      </Card>
    </>
  )
}
