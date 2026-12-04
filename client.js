/**
 * Client half of dsh-ai-session-rename.
 *
 * Adds "Rename from conversation" to the sidebar Session context menu. The
 * Host generates the title; this half applies it through the built-in
 * Session rename path so the sidebar title updates like a manual rename.
 *
 * Every string the reader sees goes through the locale table, including the
 * failure detail: the Host reports a stable failure code and this half
 * translates it, so the surface reads in the interface language rather than
 * echoing the Host's own wording.
 */
window.__ModuleLoader__.load({
  id: 'dsh-ai-session-rename',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'ai-session-rename'

    /** Menu glyph: a large four-point sparkle with a small one, i.e. "generated", never the built-in pencil. */
    const ICON_KEY = 'ai-session-rename.menu'

    function MenuIcon() {
      return h('svg', { viewBox: '0 0 16 16', width: '1em', height: '1em', fill: 'none', 'aria-hidden': true },
        h('path', {
          d: 'M8 1.4 L9.6 6.4 L14.6 8 L9.6 9.6 L8 14.6 L6.4 9.6 L1.4 8 L6.4 6.4 Z',
          fill: 'currentColor',
        }),
        h('path', {
          d: 'M12.6 11.6 l0.75 1.85 1.85 0.75 -1.85 0.75 -0.75 1.85 -0.75 -1.85 -1.85 -0.75 1.85 -0.75 Z',
          fill: 'currentColor',
        }))
    }

    const zh = {
      'menu.renameFromConversation': '根据对话重新命名',
      'notice.generating': '正在根据对话生成标题…',
      'notice.renamed': '已重命名为「{title}」',
      'failure.generate': '生成标题失败',
      'failure.rename': '重命名失败，会话可能已被关闭',
      'failure.httpStatus': '后台返回错误（{status}）',
      'failure.detail': '（{detail}）',
      'failure.unreachable': '连不上后台服务',
      'failure.malformed': '后台返回的不是本插件的接口，插件可能没有加载完整',
      'failure.noTitle': '后台没有返回标题',
      'error.no-user-messages': '这个会话里还没有你的提问，暂时没法根据对话命名。',
      'error.no-model-route': '这个会话没有记录用过的模型，也没有配置默认模型，不知道该用哪个模型生成标题。',
      'error.bad-request': '请求里没有会话标识，不知道要给哪个会话改名。',
      'error.cancelled': '标题生成被取消了。',
      'error.output-limit': '标题生成撞到了输出上限，没能写完一行标题。',
      'error.not-text': '模型没有直接给标题，而是尝试调用工具；标题必须是一行纯文本。',
      'error.empty-title': '模型返回了空标题，可以再试一次。',
      'error.model-error': '模型调用失败，没有返回标题。',
      'error.prepare-failed': '无法发起模型调用，请检查这个会话用的模型是否还能访问。',
      'error.stream-failed': '生成标题时模型调用中断了，对话可能太长或网络不稳，可以再试一次。',
      'error.no-calling-session': '这个工具只能在一个会话里被调用，当前没有可用的会话。',
      'error.not-calling-session': '只能重命名当前会话，不能改别的会话。',
      'error.no-title-service': '当前部署没有挂载会话标题服务，没法写入标题。',
      'error.rename-refused': '会话拒绝了这次重命名，它可能已经被关闭了。',
      'error.session-not-found': '找不到这个会话，它可能已经被删除了。',
      'error.session-unavailable': '读不到这个会话的内容，它可能正忙或者已经关闭。',
      'error.failed': '生成标题失败，请再试一次。',
    }

    const en = {
      'menu.renameFromConversation': 'Rename from conversation',
      'notice.generating': 'Generating a title from the conversation…',
      'notice.renamed': 'Renamed to "{title}"',
      'failure.generate': 'Could not generate a title',
      'failure.rename': 'Rename failed; the session may have been closed',
      'failure.httpStatus': 'The host returned an error ({status})',
      'failure.detail': ' ({detail})',
      'failure.unreachable': 'Could not reach the host service',
      'failure.malformed': "The host's reply was not this plugin's route; the plugin may not be fully loaded",
      'failure.noTitle': 'The host returned no title',
      'error.no-user-messages': 'This session has no messages from you to name it from yet.',
      'error.no-model-route': 'This session recorded no model, and no default model is configured.',
      'error.bad-request': 'The request carried no session id.',
      'error.cancelled': 'Title generation was cancelled.',
      'error.output-limit': 'Title generation hit the output limit before finishing one line.',
      'error.not-text': 'The model tried to call a tool instead of returning a plain one-line title.',
      'error.empty-title': 'The model returned an empty title; try again.',
      'error.model-error': 'The model call failed and returned no title.',
      'error.prepare-failed': 'The model call could not be started; check that this session’s model is still reachable.',
      'error.stream-failed': 'The model call broke while generating the title; the conversation may be long or the network unstable. Try again.',
      'error.no-calling-session': 'This tool must run inside a session, and found none.',
      'error.not-calling-session': 'Only the calling session can be renamed.',
      'error.no-title-service': 'This deployment mounts no session-title service.',
      'error.rename-refused': 'The session refused the rename; it may have been closed.',
      'error.session-not-found': 'That session no longer exists.',
      'error.session-unavailable': 'That session could not be read; it may be busy or closed.',
      'error.failed': 'Could not generate a title; try again.',
    }

    const ROUTE = 'api/ai-session-rename'

    /** An Error carrying the Host's failure code and, when present, its detail. */
    function coded(code, message, detail) {
      const error = new Error(message)
      error.code = code
      if (typeof detail === 'string' && detail.length > 0) error.detail = detail
      return error
    }

    /**
     * Ask the Host half for a title; it owns the model call and prompt.
     * Rejects with a coded error so the caller can translate the reason.
     */
    async function requestTitle(sessionId, t) {
      let response
      try {
        response = await fetch(ROUTE, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ sessionId }),
        })
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error)
        throw coded('unreachable', t('failure.unreachable'), reason)
      }
      let payload
      try {
        payload = await response.json()
      } catch {
        payload = undefined
      }
      const code = typeof payload?.error?.code === 'string' ? payload.error.code : ''
      const detail = typeof payload?.error?.detail === 'string' ? payload.error.detail : undefined
      if (!response.ok) {
        const message = payload?.error?.message
        const fallback = typeof message === 'string' && message.length > 0
          ? message
          : t('failure.httpStatus', { status: response.status })
        throw coded(code.length > 0 ? code : 'failed', fallback, detail)
      }
      if (payload === undefined) throw coded('malformed', t('failure.malformed'))
      const title = payload?.title
      if (typeof title !== 'string' || title.length === 0) throw coded('no-title', t('failure.noTitle'))
      return title
    }

    /** Translate a failure code, falling back to whatever text came with it. */
    function describe(error, t) {
      const code = typeof error?.code === 'string' ? error.code : ''
      const key = `error.${code}`
      const translated = t(key)
      const base = translated !== key
        ? translated
        : (error instanceof Error && error.message.length > 0 ? error.message : t('error.failed'))
      const detail = error?.detail
      return typeof detail === 'string' && detail.length > 0 && detail !== base
        ? `${base}${t('failure.detail', { detail })}`
        : base
    }

    return {
      inject: ['locale', 'contextMenus', 'sessions', 'slots'],

      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), `${NS}: locale`)

        ctx.effect(() => ctx.slots.inject('contextMenu.icon', () => ctx.slots.register({ name: 'contextMenu.icon', key: ICON_KEY }, MenuIcon)), `${NS}: menu icon`)

        const t = ctx.locale.bind(NS)

        /**
         * Apply an already-generated title through the Session's own rename
         * face. `SessionFace.rename` routes through `remote.session.rename`,
         * which pins the accepted title and refreshes the title projection, so
         * the sidebar row updates without a second notification path.
         */
        async function applyTitle(sessionId, title) {
          await ctx.sessions.using(sessionId, { source: 'aiSessionRename' }, async reference => {
            const result = await reference.binding.session.rename(title)
            if (!result.ok) {
              // The platform's own rejection text is English; keep it for the
              // console only so the reader never sees it in a notice.
              console.warn('[ai-session-rename] the session refused the rename:', result.error?.message)
              throw coded('rename-refused', t('failure.rename'))
            }
          })
        }

        /** Report one failed step with its own cause, never a generic message. */
        function reportFailure(summary, error) {
          ctx.contextMenus.notify(`${summary} — ${describe(error, t)}`)
        }

        ctx.effect(() => ctx.contextMenus.register({
          id: 'session.ai-rename',
          target: 'session',
          order: 210,
          resolve(target) {
            const sessionId = target.sessionId
            return [{
              id: 'rename-from-conversation',
              label: t('menu.renameFromConversation'),
              icon: { key: ICON_KEY },
              failureLabel: t('failure.rename'),
              async run() {
                ctx.contextMenus.notify(t('notice.generating'))
                let title
                try {
                  title = await requestTitle(sessionId, t)
                } catch (error) {
                  reportFailure(t('failure.generate'), error)
                  return
                }
                try {
                  await applyTitle(sessionId, title)
                } catch (error) {
                  reportFailure(t('failure.rename'), error)
                  return
                }
                ctx.contextMenus.notify(t('notice.renamed', { title }), true)
              },
            }]
          },
        }), `${NS}: session menu`)
      },
    }
  },
})
