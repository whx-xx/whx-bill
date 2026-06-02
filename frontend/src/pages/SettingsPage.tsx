import { useEffect, useRef } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Badge, Button, Card, Col, Form, Input, InputNumber, List, Popconfirm, Row, Select, Space, Switch, Table, Tag, message } from 'antd'
import {
  createAccount,
  createCategory,
  deleteAccount,
  deleteCategory,
  exportCsv,
  getAccounts,
  getCategories,
  getMessages,
  getMyProfile,
  getUnreadCount,
  importCsv,
  markAllMessagesRead,
  updateMyProfile,
} from '../api/modules'
import dayjs from 'dayjs'
import { readErrorMessage } from '../utils/errors'
import { useAuthStore } from '../store/auth'

export function SettingsPage() {
  const queryClient = useQueryClient()
  const fileRef = useRef<HTMLInputElement>(null)
  const [profileForm] = Form.useForm()
  const setProfile = useAuthStore((s) => s.setProfile)
  const accountsQuery = useQuery({ queryKey: ['accounts'], queryFn: getAccounts })
  const categoriesQuery = useQuery({ queryKey: ['categories'], queryFn: getCategories })
  const profileQuery = useQuery({ queryKey: ['profile'], queryFn: getMyProfile })
  const unreadCountQuery = useQuery({ queryKey: ['message-unread-count'], queryFn: getUnreadCount })
  const messagesQuery = useQuery({ queryKey: ['messages'], queryFn: () => getMessages(1, 10) })

  const createAccountMutation = useMutation({
    mutationFn: createAccount,
    onSuccess: () => {
      message.success('账户已创建')
      queryClient.invalidateQueries({ queryKey: ['accounts'] })
    },
    onError: (error) => message.error(readErrorMessage(error)),
  })

  const createCategoryMutation = useMutation({
    mutationFn: createCategory,
    onSuccess: () => {
      message.success('分类已创建')
      queryClient.invalidateQueries({ queryKey: ['categories'] })
    },
    onError: (error) => message.error(readErrorMessage(error)),
  })

  const updateProfileMutation = useMutation({
    mutationFn: updateMyProfile,
    onSuccess: (profile) => {
      setProfile(profile)
      message.success('个人设置已保存')
      queryClient.invalidateQueries({ queryKey: ['profile'] })
    },
    onError: (error) => message.error(readErrorMessage(error)),
  })

  const markAllReadMutation = useMutation({
    mutationFn: markAllMessagesRead,
    onSuccess: async () => {
      message.success('消息已全部标记为已读')
      await queryClient.invalidateQueries({ queryKey: ['messages'] })
      await queryClient.invalidateQueries({ queryKey: ['message-unread-count'] })
    },
    onError: (error) => message.error(readErrorMessage(error)),
  })

  useEffect(() => {
    if (!profileQuery.data) return
    profileForm.setFieldsValue(profileQuery.data)
  }, [profileForm, profileQuery.data])

  return (
    <>
      <Row gutter={16}>
        <Col span={24}>
          <Card title="账号与日报" style={{ marginBottom: 16 }}>
            <Form
              form={profileForm}
              layout="vertical"
              onFinish={(values) => updateProfileMutation.mutate(values)}
            >
              <Row gutter={16}>
                <Col span={8}>
                  <Form.Item label="昵称" name="displayName" rules={[{ required: true, message: '请输入昵称' }]}>
                    <Input placeholder="请输入昵称" />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item label="邮箱" name="email">
                    <Input placeholder="用于接收日报" />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item label="时区" name="timezone">
                    <Select
                      options={[
                        { value: 'Asia/Shanghai', label: 'Asia/Shanghai' },
                        { value: 'Asia/Tokyo', label: 'Asia/Tokyo' },
                        { value: 'UTC', label: 'UTC' },
                      ]}
                    />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item label="开启日报" name="reportEnabled" valuePropName="checked">
                    <Switch />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item label="报表频率" name="reportFrequency">
                    <Select options={[{ value: 'DAILY', label: '每天' }]} />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item label="发送时间" name="reportSendTime">
                    <Input placeholder="08:00" />
                  </Form.Item>
                </Col>
              </Row>
              <Button type="primary" htmlType="submit" loading={updateProfileMutation.isPending}>
                保存设置
              </Button>
            </Form>
          </Card>
        </Col>
        <Col span={12}>
          <Card title="账户管理" style={{ marginBottom: 16 }}>
            <Form
              layout="inline"
              onFinish={(values) => createAccountMutation.mutate(values)}
              initialValues={{ initialBalance: 0, type: 'cash' }}
            >
              <Form.Item name="name" rules={[{ required: true }]}>
                <Input placeholder="账户名" />
              </Form.Item>
              <Form.Item name="type" rules={[{ required: true }]}>
                <Input placeholder="类型" />
              </Form.Item>
              <Form.Item name="initialBalance" rules={[{ required: true }]}>
                <InputNumber precision={2} />
              </Form.Item>
              <Form.Item>
                <Button type="primary" htmlType="submit">
                  新增
                </Button>
              </Form.Item>
            </Form>
            <Table
              rowKey="id"
              style={{ marginTop: 12 }}
              pagination={false}
              dataSource={accountsQuery.data ?? []}
              columns={[
                { title: '名称', dataIndex: 'name' },
                { title: '类型', dataIndex: 'type' },
                { title: '期初余额', dataIndex: 'initialBalance' },
                {
                  title: '操作',
                  render: (_, row) => (
                    <Popconfirm
                      title="确认删除?"
                      onConfirm={async () => {
                        try {
                          await deleteAccount(row.id)
                          await queryClient.invalidateQueries({ queryKey: ['accounts'] })
                        } catch (error) {
                          message.error(readErrorMessage(error))
                        }
                      }}
                    >
                      <Button danger size="small">
                        删除
                      </Button>
                    </Popconfirm>
                  ),
                },
              ]}
            />
          </Card>
        </Col>
        <Col span={12}>
          <Card title="分类管理" style={{ marginBottom: 16 }}>
            <Form
              layout="inline"
              onFinish={(values) => createCategoryMutation.mutate(values)}
              initialValues={{ type: 'expense' }}
            >
              <Form.Item name="name" rules={[{ required: true }]}>
                <Input placeholder="分类名" />
              </Form.Item>
              <Form.Item name="type" rules={[{ required: true }]}>
                <Select style={{ width: 120 }} options={[{ value: 'expense', label: '支出' }, { value: 'income', label: '收入' }]} />
              </Form.Item>
              <Form.Item>
                <Button type="primary" htmlType="submit">
                  新增
                </Button>
              </Form.Item>
            </Form>
            <Table
              rowKey="id"
              style={{ marginTop: 12 }}
              pagination={false}
              dataSource={categoriesQuery.data ?? []}
              columns={[
                { title: '名称', dataIndex: 'name' },
                { title: '类型', dataIndex: 'type' },
                { title: '系统', dataIndex: 'isSystem', render: (v) => (v ? '是' : '否') },
                {
                  title: '操作',
                  render: (_, row) => (
                    <Popconfirm
                      title="确认删除?"
                      onConfirm={async () => {
                        try {
                          await deleteCategory(row.id)
                          await queryClient.invalidateQueries({ queryKey: ['categories'] })
                        } catch (error) {
                          message.error(readErrorMessage(error))
                        }
                      }}
                    >
                      <Button danger size="small" disabled={row.isSystem}>
                        删除
                      </Button>
                    </Popconfirm>
                  ),
                },
              ]}
            />
          </Card>
        </Col>
      </Row>

      <Row gutter={16}>
        <Col span={12}>
          <Card title="导入导出">
            <Space>
              <Button
                onClick={() =>
                  exportCsv(dayjs().startOf('month').format('YYYY-MM-DD'), dayjs().endOf('month').format('YYYY-MM-DD'))
                }
              >
                导出本月 CSV
              </Button>
              <Button onClick={() => fileRef.current?.click()}>导入 CSV</Button>
              <input
                ref={fileRef}
                type="file"
                accept=".csv"
                style={{ display: 'none' }}
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  if (!file) return
                  try {
                    await importCsv(file)
                    message.success('导入完成')
                    await queryClient.invalidateQueries({ queryKey: ['transactions'] })
                    await queryClient.invalidateQueries({ queryKey: ['messages'] })
                    await queryClient.invalidateQueries({ queryKey: ['message-unread-count'] })
                  } catch (error) {
                    message.error(readErrorMessage(error))
                  }
                }}
              />
            </Space>
          </Card>
        </Col>
        <Col span={12}>
          <Card
            title={
              <Space>
                <span>系统消息</span>
                <Badge count={unreadCountQuery.data ?? 0} />
              </Space>
            }
            extra={
              <Button type="link" onClick={() => markAllReadMutation.mutate()} loading={markAllReadMutation.isPending}>
                全部已读
              </Button>
            }
          >
            <List
              dataSource={messagesQuery.data ?? []}
              locale={{ emptyText: '暂无系统消息' }}
              renderItem={(item) => (
                <List.Item>
                  <List.Item.Meta
                    title={
                      <Space>
                        <span>{item.title}</span>
                        {item.status === 'UNREAD' && <Tag color="green">未读</Tag>}
                      </Space>
                    }
                    description={
                      <Space direction="vertical" size={2}>
                        <span>{item.content}</span>
                        <span style={{ color: '#98a2b3', fontSize: 12 }}>{dayjs(item.createdAt).format('YYYY-MM-DD HH:mm')}</span>
                      </Space>
                    }
                  />
                </List.Item>
              )}
            />
          </Card>
        </Col>
      </Row>
    </>
  )
}
