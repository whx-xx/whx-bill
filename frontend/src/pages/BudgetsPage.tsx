import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Card, DatePicker, Form, InputNumber, Select, Space, Table, message } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import dayjs from 'dayjs'
import { defaultMonth, getBudgetProgress, getCategories, saveBudget } from '../api/modules'
import { readErrorMessage } from '../utils/errors'

type BudgetFormRow = {
  categoryId?: number
  amount: number
}

export function BudgetsPage() {
  const [month, setMonth] = useState(defaultMonth())
  const [rows, setRows] = useState<BudgetFormRow[]>([{ amount: 0 }])
  const queryClient = useQueryClient()
  const categoriesQuery = useQuery({ queryKey: ['categories'], queryFn: getCategories })
  const progressQuery = useQuery({
    queryKey: ['budget-progress', month],
    queryFn: () => getBudgetProgress(month),
  })

  const saveMutation = useMutation({
    mutationFn: (items: BudgetFormRow[]) => saveBudget(month, items),
    onSuccess: () => {
      message.success('预算已保存')
      queryClient.invalidateQueries({ queryKey: ['budget-progress', month] })
    },
    onError: (error) => message.error(readErrorMessage(error)),
  })

  return (
    <>
      <Card style={{ marginBottom: 16 }} title="月度预算设置">
        <Space direction="vertical" style={{ width: '100%' }}>
          <DatePicker locale={zhCN.DatePicker} picker="month" value={dayjs(month)} onChange={(v) => setMonth(v ? v.format('YYYY-MM') : defaultMonth())} />
          <Form layout="vertical">
            {rows.map((_, index) => (
              <Space key={index} align="start" style={{ display: 'flex' }}>
                <Form.Item label={index === 0 ? '分类' : ''}>
                  <Select
                    allowClear
                    style={{ width: 240 }}
                    placeholder="空值表示总预算"
                    value={rows[index].categoryId}
                    onChange={(v) => {
                      const next = [...rows]
                      next[index].categoryId = v
                      setRows(next)
                    }}
                    options={(categoriesQuery.data ?? []).map((c) => ({ value: c.id, label: `${c.type}/${c.name}` }))}
                  />
                </Form.Item>
                <Form.Item label={index === 0 ? '预算金额' : ''}>
                  <InputNumber
                    min={0}
                    precision={2}
                    style={{ width: 180 }}
                    value={rows[index].amount}
                    onChange={(v) => {
                      const next = [...rows]
                      next[index].amount = Number(v ?? 0)
                      setRows(next)
                    }}
                  />
                </Form.Item>
                <Button
                  danger
                  disabled={rows.length === 1}
                  onClick={() => setRows(rows.filter((_, i) => i !== index))}
                >
                  删除
                </Button>
              </Space>
            ))}
          </Form>
          <Space>
            <Button onClick={() => setRows([...rows, { amount: 0 }])}>新增一行</Button>
            <Button type="primary" loading={saveMutation.isPending} onClick={() => saveMutation.mutate(rows)}>
              保存预算
            </Button>
          </Space>
        </Space>
      </Card>

      <Card title="预算执行进度">
        <Table
          rowKey={(row) => String(row.categoryId ?? 'total')}
          loading={progressQuery.isLoading}
          dataSource={progressQuery.data ?? []}
          pagination={false}
          columns={[
            { title: '分类', dataIndex: 'categoryName' },
            { title: '预算', dataIndex: 'budgetAmount' },
            { title: '已支出', dataIndex: 'spentAmount' },
            { title: '剩余', dataIndex: 'remainAmount' },
          ]}
        />
      </Card>
    </>
  )
}
