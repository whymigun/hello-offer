export default function MockPage() {
  return (
    <div className="mock-page" aria-hidden="true">
      <header className="mock-topbar">
        <span className="mock-brand">
          <span className="mock-brand-dot" />
          招聘网站（模拟页面背景）
        </span>
        <span className="mock-nav-item">首页</span>
        <span className="mock-nav-item">消息</span>
        <span className="mock-nav-item">我的</span>
      </header>
      <main className="mock-content">
        <div className="mock-job-card">
          <div className="mock-line mock-line-title" />
          <div className="mock-line" style={{ width: '38%' }} />
          <div className="mock-tags">
            <span className="mock-tag" />
            <span className="mock-tag" />
            <span className="mock-tag" />
          </div>
          <div className="mock-line" style={{ width: '94%' }} />
          <div className="mock-line" style={{ width: '88%' }} />
          <div className="mock-line" style={{ width: '61%' }} />
        </div>
        <div className="mock-job-card">
          <div className="mock-line mock-line-title" style={{ width: '34%' }} />
          <div className="mock-line" style={{ width: '44%' }} />
          <div className="mock-line" style={{ width: '90%' }} />
          <div className="mock-line" style={{ width: '72%' }} />
        </div>
        <p className="mock-note">模拟网页背景 · 页面右侧「求职打招呼」图标可拖动，点击展开小窗口</p>
      </main>
    </div>
  )
}