import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { get, post } from '../lib/api.js'
import { useSession } from '../lib/session.jsx'
import { useI18n } from '../i18n/index.jsx'
import { Empty, Icon, Loading } from '../components/ui.jsx'

export default function Messages() {
  const { t } = useI18n()
  const { user } = useSession()
  const [params, setParams] = useSearchParams()
  const [threads, setThreads] = useState(null)
  const [messages, setMessages] = useState([])
  const [body, setBody] = useState('')
  const [storeId, setStoreId] = useState(params.get('store') || null)
  const endRef = useRef(null)

  useEffect(() => {
    get('/messages').then((data) => setThreads(data.items)).catch(() => setThreads([]))
  }, [])

  useEffect(() => {
    if (!storeId) { setMessages([]); return }
    get(`/messages/${storeId}`).then((data) => setMessages(data.items)).catch(() => setMessages([]))
  }, [storeId])

  useEffect(() => { endRef.current?.scrollIntoView({ block: 'nearest' }) }, [messages])

  const send = async (e) => {
    e.preventDefault()
    if (!body.trim() || !storeId) return
    const text = body
    setBody('')
    const result = await post(`/messages/${storeId}`, { body: text })
    setMessages((prev) => [...prev, result.message])
    get('/messages').then((data) => setThreads(data.items)).catch(() => {})
  }

  if (user?.role === 'seller') {
    return (
      <div className="container page">
        <Empty icon="message" title={t('seller.messages')} body={t('seller.select_thread')}
          action={<Link to="/seller?tab=messages" className="btn btn-primary">{t('seller.messages')}</Link>} />
      </div>
    )
  }

  if (!threads) return <Loading />

  const active = threads.find((thread) => String(thread.store_id) === String(storeId))

  return (
    <div className="container page">
      <h1 className="mb-2" style={{ fontSize: 'clamp(1.6rem, 4vw, 2.2rem)' }}>{t('nav.messages')}</h1>

      <div className="split">
        <div className="card" style={{ minHeight: 420, display: 'flex', flexDirection: 'column' }}>
          {!storeId ? (
            <div style={{ padding: 24 }}>
              <p className="small muted">{t('seller.select_thread')}</p>
            </div>
          ) : (
            <>
              <div className="row-between" style={{ padding: '12px 16px', borderBottom: '1px solid var(--line)' }}>
                <div className="row">
                  <div className="avatar">
                    <img src={active?.logo_url || `/api/art/store-${storeId}.svg?mono=NL`} alt="" />
                  </div>
                  <div>
                    <strong className="small">{active?.store_name || '—'}</strong>
                    <div className="tiny muted">{t('seller.customer')}: {user?.full_name}</div>
                  </div>
                </div>
                {active?.store_slug && <Link to={`/shago/${active.store_slug}`} className="btn btn-ghost btn-sm">{t('product.view_store')}</Link>}
              </div>

              <div className="msg-list" style={{ padding: '14px 16px', flex: 1 }}>
                {messages.length === 0 && <p className="small muted">{t('seller.no_messages')}</p>}
                {messages.map((message) => (
                  <div key={message.id} className={`msg-bubble ${message.sender_id === user?.id ? 'me' : ''}`}>
                    {message.body}
                    <div className="msg-time">{new Date(message.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</div>
                  </div>
                ))}
                <div ref={endRef} />
              </div>

              <form onSubmit={send} className="row" style={{ padding: 12, borderTop: '1px solid var(--line)' }}>
                <input className="input" value={body} onChange={(e) => setBody(e.target.value)}
                  placeholder={t('cart.notes')} aria-label={t('common.submit')} />
                <button type="submit" className="btn btn-primary" disabled={!body.trim()}>
                  <Icon name="arrow" size={17} />
                </button>
              </form>
            </>
          )}
        </div>

        <aside className="stack">
          <div className="card">
            <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--line)' }}>
              <strong className="small">{t('seller.messages')}</strong>
            </div>
            {threads.length === 0 ? (
              <div style={{ padding: 18 }}>
                <p className="small muted">{t('seller.no_messages')}</p>
                <Link to="/kasuwa?tab=stores" className="btn btn-outline btn-sm mt-2">{t('market.tab_stores')}</Link>
              </div>
            ) : (
              <div>
                {threads.map((thread) => (
                  <button key={thread.store_id} type="button"
                    onClick={() => { setStoreId(thread.store_id); setParams({ store: thread.store_id }, { replace: true }) }}
                    style={{
                      display: 'flex', gap: 10, width: '100%', textAlign: 'left', padding: '12px 14px',
                      border: 0, borderBottom: '1px solid var(--line)', background: String(thread.store_id) === String(storeId) ? 'var(--sand-soft)' : 'transparent',
                      cursor: 'pointer', alignItems: 'center'
                    }}>
                    <div className="avatar"><img src={thread.logo_url || `/api/art/store-${thread.store_id}.svg?mono=NL`} alt="" /></div>
                    <div className="grow" style={{ minWidth: 0 }}>
                      <div className="row-between">
                        <strong className="small">{thread.store_name}</strong>
                        {thread.unread > 0 && <span className="badge badge-gold">{thread.unread}</span>}
                      </div>
                      <div className="tiny muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {thread.last_body}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  )
}
