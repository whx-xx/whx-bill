import { PieChartOutlined, SettingOutlined, WalletOutlined, BarChartOutlined, UnorderedListOutlined, LogoutOutlined } from '@ant-design/icons'
import { Button, Layout, Menu, Space, Typography, message } from 'antd'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { logout } from '../api/modules'
import { useAuthStore } from '../store/auth'

const { Header, Sider, Content } = Layout

export function AppLayout() {
  const location = useLocation()
  const navigate = useNavigate()
  const clear = useAuthStore((s) => s.clear)

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider width={220} theme="light">
        <div style={{ padding: '20px 16px', fontWeight: 700, fontSize: 18 }}>YimuBill Web</div>
        <Menu
          mode="inline"
          selectedKeys={[location.pathname]}
          items={[
            { key: '/', icon: <WalletOutlined />, label: '总览' },
            { key: '/transactions', icon: <UnorderedListOutlined />, label: '流水' },
            { key: '/budgets', icon: <PieChartOutlined />, label: '预算' },
            { key: '/stats', icon: <BarChartOutlined />, label: '统计' },
            { key: '/settings', icon: <SettingOutlined />, label: '设置' },
          ]}
          onClick={({ key }) => navigate(key)}
        />
      </Sider>
      <Layout>
        <Header style={{ background: '#fff', borderBottom: '1px solid #f0f0f0', paddingInline: 20 }}>
          <Space style={{ width: '100%', justifyContent: 'space-between' }}>
            <Typography.Title level={4} style={{ margin: 0 }}>
              账单管理
            </Typography.Title>
            <Button
              icon={<LogoutOutlined />}
              onClick={async () => {
                try {
                  await logout()
                } finally {
                  clear()
                  message.success('已退出登录')
                  navigate('/login')
                }
              }}
            >
              退出
            </Button>
          </Space>
        </Header>
        <Content style={{ padding: 20 }}>
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  )
}
