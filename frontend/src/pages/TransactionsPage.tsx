import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Card, DatePicker, Form, Input, InputNumber, Modal, Popconfirm, Select, Space, Table, message } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import dayjs from 'dayjs'
import { createTransaction, deleteTransaction, getAccounts, getCategories, getTransactions } from '../api/modules'
import type { Transaction } from '../types'
import { readErrorMessage } from '../utils/errors'

export function TransactionsPage() {
  const [page, setPage] = useState(1)
  const [size] = useState(20)
  const [open, setOpen] = useState(false)
  const [from, setFrom] = useState(dayjs().startOf('month'))
  const [to, setTo] = useState(dayjs().endOf('month'))
  const [type, setType] = useState<string>()
  const [accountId, setAccountId] = useState<number>()
  const [categoryId, setCategoryId] = useState<number>()
  const [form] = Form.useForm()
  const queryClient = useQueryClient()

  const accountsQuery = useQuery({ queryKey: ['accounts'], queryFn: getAccounts })
  const categoriesQuery = useQuery({ queryKey: ['categories'], queryFn: getCategories })

  const queryParams = useMemo(
    () => ({
      page,
      size,
      from: from.startOf('day').format('YYYY-MM-DDTHH:mm:ss'),
      to: to.endOf('day').format('YYYY-MM-DDTHH:mm:ss'),
      type,
      accountId,
      categoryId,
    }),
    [page, size, from, to, type, accountId, categoryId],
  )

  const transactionsQuery = useQuery({
    queryKey: ['transactions', queryParams],
    queryFn: () => getTransactions(queryParams),
  })

  const createMutation = useMutation({
    mutationFn: createTransaction,
    onSuccess: () => {
      setOpen(false)
      form.resetFields()
      message.success('新增成功')
      queryClient.invalidateQueries({ queryKey: ['transactions'] })
      queryClient.invalidateQueries({ queryKey: ['overview'] })
    },
    onError: (error) => message.error(readErrorMessage(error)),
  })

  const deleteMutation = useMutation({
    mutationFn: deleteTransaction,
    onSuccess: () => {
      message.success('删除成功')
      queryClient.invalidateQueries({ queryKey: ['transactions'] })
      queryClient.invalidateQueries({ queryKey: ['overview'] })
    },
    onError: (error) => message.error(readErrorMessage(error)),
  })

  return (
    <>
      <Card style={{ marginBottom: 16 }}>
        <Space wrap>
          <DatePicker locale={zhCN.DatePicker} value={from} onChange={(v) => setFrom(v ?? dayjs().startOf('month'))} />
          <DatePicker locale={zhCN.DatePicker} value={to} onChange={(v) => setTo(v ?? dayjs().endOf('month'))} />
          <Select
            placeholder="类型"
            allowClear
            value={type}
            style={{ width: 120 }}
            onChange={setType}
            options={[
              { value: 'income', label: '收入' },
              { value: 'expense', label: '支出' },
              { value: 'transfer', label: '转账' },
            ]}
          />
          <Select
            placeholder="账户"
            allowClear
            value={accountId}
            style={{ width: 180 }}
            onChange={setAccountId}
            options={(accountsQuery.data ?? []).map((a) => ({ value: a.id, label: a.name }))}
          />
          <Select
            placeholder="分类"
            allowClear
            value={categoryId}
            style={{ width: 180 }}
            onChange={setCategoryId}
            options={(categoriesQuery.data ?? []).map((a) => ({ value: a.id, label: `${a.type}/${a.name}` }))}
          />
          <Button type="primary" onClick={() => setOpen(true)}>
            记一笔
          </Button>
        </Space>
      </Card>

      <Card>
        <Table<Transaction>
          rowKey="id"
          loading={transactionsQuery.isLoading}
          dataSource={transactionsQuery.data?.records ?? []}
          pagination={{
            current: page,
            pageSize: size,
            total: transactionsQuery.data?.total ?? 0,
            onChange: setPage,
          }}
          columns={[
            { title: '时间', dataIndex: 'occurTime' },
            { title: '类型', dataIndex: 'type' },
            { title: '金额', dataIndex: 'amount' },
            { title: '账户ID', dataIndex: 'accountId' },
            { title: '分类ID', dataIndex: 'categoryId' },
            { title: '备注', dataIndex: 'note' },
            {
              title: '操作',
              render: (_, row) => (
                <Popconfirm title="确认删除?" onConfirm={() => deleteMutation.mutate(row.id)}>
                  <Button danger size="small">
                    删除
                  </Button>
                </Popconfirm>
              ),
            },
          ]}
        />
      </Card>

      <Modal
        title="新增流水"
        open={open}
        onCancel={() => setOpen(false)}
        onOk={() => form.submit()}
        confirmLoading={createMutation.isPending}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={(values) => {
            createMutation.mutate({
              accountId: values.accountId,
              categoryId: values.categoryId,
              type: values.type,
              amount: values.amount,
              occurTime: values.occurTime.format('YYYY-MM-DDTHH:mm:ss'),
              note: values.note,
              tags: values.tags,
              transferTargetAccountId: values.transferTargetAccountId,
            })
          }}
          initialValues={{ type: 'expense', occurTime: dayjs() }}
        >
          <Form.Item name="type" label="类型" rules={[{ required: true }]}>
            <Select
              options={[
                { value: 'income', label: '收入' },
                { value: 'expense', label: '支出' },
                { value: 'transfer', label: '转账' },
              ]}
            />
          </Form.Item>
          <Form.Item name="amount" label="金额" rules={[{ required: true }]}>
            <InputNumber min={0.01} precision={2} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="occurTime" label="时间" rules={[{ required: true }]}>
            <DatePicker locale={zhCN.DatePicker} showTime style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="accountId" label="账户" rules={[{ required: true }]}>
            <Select options={(accountsQuery.data ?? []).map((a) => ({ value: a.id, label: a.name }))} />
          </Form.Item>
          <Form.Item noStyle shouldUpdate>
            {({ getFieldValue }) =>
              getFieldValue('type') === 'transfer' ? (
                <Form.Item name="transferTargetAccountId" label="转入账户" rules={[{ required: true }]}>
                  <Select options={(accountsQuery.data ?? []).map((a) => ({ value: a.id, label: a.name }))} />
                </Form.Item>
              ) : (
                <Form.Item name="categoryId" label="分类" rules={[{ required: true }]}>
                  <Select
                    options={(categoriesQuery.data ?? [])
                      .filter((c) => c.type === getFieldValue('type'))
                      .map((c) => ({ value: c.id, label: c.name }))}
                  />
                </Form.Item>
              )
            }
          </Form.Item>
          <Form.Item name="note" label="备注">
            <Input />
          </Form.Item>
          <Form.Item name="tags" label="标签">
            <Input placeholder="逗号分隔" />
          </Form.Item>
        </Form>
      </Modal>
    </>
  )
}
