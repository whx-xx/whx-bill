import { LockOutlined, MailOutlined, UserOutlined } from '@ant-design/icons'
import { useEffect, useState } from 'react'
import { Button, Form, Input, message } from 'antd'
import { useNavigate } from 'react-router-dom'
import { login, register } from '../api/modules'
import { useAuthStore } from '../store/auth'
import { readErrorMessage } from '../utils/errors'
import './login.css'

export function LoginPage() {
  const [loading, setLoading] = useState(false)
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const setAuth = useAuthStore((s) => s.setAuth)
  const accessToken = useAuthStore((s) => s.accessToken)
  const navigate = useNavigate()

  useEffect(() => {
    if (accessToken) {
      navigate('/', { replace: true })
    }
  }, [accessToken, navigate])

  return (
    <div className="login-page">
      <div className="login-shell">
        <section className="login-brand-panel">
          <div className="login-brand-card">
            <div className="login-brand-badge">轻量登录</div>
            <h1>登录后直接回到你的记账工作区。</h1>
            <p>保持首页一致的卡片布局、输入节奏和操作路径，把注意力留给账单本身。</p>
          </div>

          <div className="login-preview-grid">
            <div className="login-preview-card wide soft">
              <div className="login-preview-stack">
                <span className="login-preview-label">已接入</span>
                <strong>登录认证</strong>
                <small>Spring Security / JWT / Refresh Token</small>
              </div>
              <div className="login-preview-stack">
                <span className="login-preview-label">已准备</span>
                <strong>缓存与日报</strong>
                <small>Redis 缓存、站内消息、定时邮件报表</small>
              </div>
            </div>
          </div>
        </section>

        <section className="login-form-panel">
          <div className="login-form-card">
            <div className="login-form-top">
              <div>
                <div className="login-form-kicker">欢迎回来</div>
                <div className="login-form-title">{mode === 'login' ? '登录你的账本' : '创建新账号'}</div>
                <div className="login-form-subtitle">
                  {mode === 'login' ? '继续使用你的首页、搜索和统计工作区。' : '注册后即可开始导入账单和管理资产。'}
                </div>
              </div>
              <div className="login-mode-switch">
                <button type="button" className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>
                  登录
                </button>
                <button type="button" className={mode === 'register' ? 'active' : ''} onClick={() => setMode('register')}>
                  注册
                </button>
              </div>
            </div>

            {mode === 'login' ? (
              <Form
                layout="vertical"
                className="login-form"
                onFinish={async (values) => {
                  setLoading(true)
                  try {
                    const tokens = await login(values)
                    setAuth(tokens)
                    message.success('登录成功')
                    navigate('/', { replace: true })
                  } catch (error) {
                    message.error(readErrorMessage(error))
                  } finally {
                    setLoading(false)
                  }
                }}
              >
                <Form.Item label="账号" name="login" rules={[{ required: true, message: '请输入账号' }]}>
                  <Input prefix={<MailOutlined />} placeholder="手机号或邮箱" size="large" />
                </Form.Item>
                <Form.Item label="密码" name="password" rules={[{ required: true, message: '请输入密码' }]}>
                  <Input.Password prefix={<LockOutlined />} placeholder="请输入密码" size="large" />
                </Form.Item>
                <Button type="primary" htmlType="submit" loading={loading} block size="large" className="login-submit-btn">
                  登录
                </Button>
              </Form>
            ) : (
              <Form
                layout="vertical"
                className="login-form"
                onFinish={async (values) => {
                  setLoading(true)
                  try {
                    await register(values)
                    message.success('注册成功，请登录')
                    setMode('login')
                  } catch (error) {
                    message.error(readErrorMessage(error))
                  } finally {
                    setLoading(false)
                  }
                }}
              >
                <Form.Item label="昵称" name="displayName" rules={[{ required: true, message: '请输入昵称' }]}>
                  <Input prefix={<UserOutlined />} placeholder="请输入昵称" size="large" />
                </Form.Item>
                <Form.Item label="账号" name="login" rules={[{ required: true, message: '请输入账号' }]}>
                  <Input prefix={<MailOutlined />} placeholder="手机号或邮箱" size="large" />
                </Form.Item>
                <Form.Item label="密码" name="password" rules={[{ required: true, min: 6, message: '至少输入 6 位密码' }]}>
                  <Input.Password prefix={<LockOutlined />} placeholder="至少 6 位" size="large" />
                </Form.Item>
                <Button type="primary" htmlType="submit" loading={loading} block size="large" className="login-submit-btn">
                  注册并继续
                </Button>
              </Form>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
