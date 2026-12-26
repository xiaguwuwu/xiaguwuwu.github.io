'use strict'

// All copy is fictional. The only state is the current tab's in-memory model.
const samples = {
  web: {
    name: '官网欢迎语',
    material: '海风书店在海堤边，想用一句像朋友打招呼的话欢迎进店的读者。',
    request: '给海风书店的官网写一句欢迎语。',
    drafts: ['顺着海风走进来，挑一本陪你慢慢读的书。', '吹吹海风，翻翻书。', '来海边读书。'],
    warm: '你来啦，窗边那张读书椅还空着。',
    formal: '欢迎来到海风书店，愿您在此找到心仪的读物。',
  },
  notes: {
    name: '店长访谈',
    material: '店长说，“每周六傍晚，大家带本读过的书来。交换之前，先讲讲这本书在你手里的故事。”',
    request: '再把店长访谈整理成一段纪要。',
    drafts: [
      '店长计划每周六傍晚办一场旧书交换会。每人带一本书，交换前先讲讲和它的故事。',
      '每周六傍晚，读者带一本旧书来店里，先讲故事，再交换。',
      '周六傍晚，讲故事，换旧书。',
    ],
    warm: '店长想和邻居们约个周六，每人带一本旧书，聊聊为什么舍不得它，再把它交给下一个读者。',
    formal: '书店拟于每周六傍晚举办旧书交换活动，参与者将在交换前分享个人阅读经历。',
  },
  event: {
    name: '活动邀请',
    material: '海风书店每周六傍晚举办旧书交换会。请读者携一本旧书到场，先讲故事，再交换。',
    drafts: [
      '这周六傍晚，带一本读过的书来海风书店吧。说说你和它的故事，再带一本别人的心头好回家。',
      '周六傍晚，带一本旧书来海风书店，换一个新故事。',
      '周六傍晚，海风书店见！',
    ],
    warm: '周六傍晚来海风书店坐坐吧，带上你喜欢的一本旧书，我们等你来讲它的故事。',
    formal: '诚邀您于周六傍晚参加海风书店旧书交换会，请携带一本旧书并分享阅读心得。',
  },
}
const $ = (s) => document.querySelector(s)
const field = $('textarea')
const panel = $('#panel')
const feed = $('#feed')
const scrollBox = $('#scroll')
const esc = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const icon = (name) => `<svg class="i" aria-hidden="true"><use href="#${name}"/></svg>`
const art = (id) => `<img src="./${id}.svg" width="56" height="56" alt="">`
const tasks = new Map()
const queue = []
let pinned, question, running, timer, noticeTimer, view, serial
const attempts = new Map()
const btn = (action, text, attrs = '') => `<button data-action="${action}" ${attrs}>${text}</button>`
function notice(text) {
  clearTimeout(noticeTimer)
  $('#notice').textContent = text
  noticeTimer = setTimeout(() => {
    $('#notice').textContent = ''
  }, 2600)
}
function taskFor(id) {
  if (!tasks.has(id)) tasks.set(id, { id, history: [], current: null, cancelled: null })
  return tasks.get(id)
}
function label(task) {
  if (task.current) return task.current === running ? '正在处理' : '排队中'
  if (task.cancelled) return '已取消'
  return '第 ' + task.history.length + ' 版'
}
function status(task) {
  const state = task.current
    ? task.current === running
      ? 'active'
      : 'waiting'
    : task.cancelled
      ? 'stopped'
      : 'done'
  const mark =
    state === 'active'
      ? '<span class="spinner"></span>'
      : icon({ waiting: 'clock', stopped: 'halt', done: 'check' }[state])
  return `<span class="status ${state}">${mark}<span>${label(task)}</span></span>`
}
function card(task) {
  const id = task.id
  return btn(
    'open',
    art(id) +
      `<span class="caption"><strong>${samples[id].name}</strong>${status(task)}</span>` +
      icon('next'),
    `data-id="${id}" class="card ${task.current === running && running ? 'working' : ''}"`,
  )
}
function cards() {
  const items = [...tasks.values()]
  const count = queue.length + Number(Boolean(running))
  $('#summary').textContent = count
    ? `进行中 ${running ? 1 : 0}` + (queue.length ? ` · 排队 ${queue.length}` : '')
    : `全部任务 ${items.length}`
  const buttons = items.map(card).join('')
  if ($('#cards').innerHTML !== buttons) $('#cards').innerHTML = buttons
  if (panel.open && view.kind === 'all') $('#all-list').innerHTML = buttons
  const pair = $('[data-example="两份都改短"]')
  pair.textContent = items.length > 2 ? '官网访谈精简' : '两份都改短'
}
function say(text, user = false) {
  const line = document.createElement('div')
  line.className = user ? 'user' : 'reply'
  line.innerHTML = user ? `<p>${esc(text)}</p>` : `<div><p>${esc(text)}</p></div>`
  if (user) line.id = 'line-' + ++serial
  feed.append(line)
  return line
}
function response(job) {
  const name = samples[job.id].name
  const state = job.version
    ? '第 ' + job.version + ' 版'
    : job.cancelled
      ? '已取消'
      : label(tasks.get(job.id))
  job.line.className = 'reply'
  job.line.innerHTML =
    '<div>' +
    btn(
      'open',
      name + '<span>·</span>' + state + icon('next'),
      `class="trace" data-id="${job.id}" data-version="${job.version || 0}" data-seq="${job.seq}"`,
    ) +
    (job.version ? `<p>${esc(job.result)}</p>` : '') +
    '</div>'
}
function bottom() {
  scrollBox.scrollTop = scrollBox.scrollHeight
}
function target(id) {
  pinned = id
  $('#target').innerHTML = id
    ? btn('unpin', '接着改 · ' + samples[id].name + icon('close'), 'aria-label="清除指定任务"')
    : ''
  field.placeholder = id ? '试试“更亲切一点”或“再短点”' : '想改哪一份？也可以点示例'
}
function setInput() {
  $('.send').disabled = !field.value.trim()
}
function update(job) {
  const follow = scrollBox.scrollHeight - scrollBox.scrollTop - scrollBox.clientHeight < 65
  response(job)
  cards()
  if (panel.open && view.kind === 'detail' && view.id === job.id && !view.version && !view.prior)
    showDetail(job.id)
  if (follow) bottom()
}
function advance() {
  if (running || !queue.length) return
  const job = (running = queue.shift())
  update(job)
  timer = setTimeout(() => {
    if (running !== job) return
    const task = tasks.get(job.id)
    task.current = null
    task.history.push(job)
    job.version = task.history.length
    running = null
    update(job)
    advance()
  }, 3200)
}
function cancel(task) {
  const job = task.current
  if (!job || job !== view.confirm) return showDetail(task.id)
  job.cancelled = true
  task.cancelled = job
  task.current = null
  if (running === job) {
    clearTimeout(timer)
    running = null
  } else queue.splice(queue.indexOf(job), 1)
  update(job)
  advance()
}
function enqueue(id, request, origin, result, seed = false) {
  const task = taskFor(id)
  const job = {
    id,
    request,
    origin,
    result,
    seq: attempts.size + 1,
    line: document.createElement('div'),
  }
  attempts.set(job.seq, job)
  feed.append(job.line)
  task.cancelled = null
  if (seed) {
    task.history.push(job)
    job.version = 1
  } else {
    task.current = job
    queue.push(job)
  }
  response(job)
}
function reset() {
  clearTimeout(timer)
  clearTimeout(noticeTimer)
  $('#notice').textContent = ''
  running = question = null
  queue.length = serial = 0
  tasks.clear()
  attempts.clear()
  feed.replaceChildren()
  for (const id of ['web', 'notes']) {
    const s = samples[id]
    const origin = say(s.request, true)
    enqueue(id, s.request, origin, s.drafts[0], true)
  }
  field.value = ''
  setInput()
  target(null)
  cards()
  scrollBox.scrollTop = 0
}

// Scope is deliberately small. Unsupported requests never run a task.
function parse(text) {
  // Recognize whole sample commands. A mention in a quote is not an instruction.
  const command = text
    .trim()
    .replace(/[。！!？?]+$/u, '')
    .replace(/\s+/gu, '')
    .replace(/^(?:请)?(?:帮我|给我)?(?:把|将)?/u, '')
  const paired =
    /^(?:(?:这)?(?:两份|两个|这俩)|官网(?:和|与|、)?访谈)(?:都|一起|同时)?(?:再)?(?:改短|缩短|精简|简洁|短)(?:一点|点|一些)?$/u
  if (paired.test(command)) {
    if (tasks.size > 2 && !command.startsWith('官网')) return null
    return { ids: ['web', 'notes'], tone: 'short' }
  }
  const create = [
    [
      'web',
      /^(?:再|重|重新)?(?:给海风书店的?)?(?:官网|首页)?写(?:一个|一句|个)?(?:海风书店的?)?(?:官网|首页)?欢迎语$/u,
    ],
    ['notes', /^(?:再)?整理(?:一份|一下)?(?:店长)?访谈(?:纪要)?$/u],
    [
      'event',
      /^(?:再|重|重新)?(?:写|起草|生成)(?:一封|一个|一份|个)?(?:旧书交换会|活动)?邀请(?:函|信)?$/u,
    ],
  ]
  for (const [id, pattern] of create) if (pattern.test(command)) return { ids: [id], tone: '' }
  const target =
    /^(官网(?:首页)?(?:欢迎语|文案)?|首页(?:欢迎语)?|欢迎语|店长访谈(?:纪要)?|访谈(?:纪要)?|采访|纪要|(?:活动)?邀请(?:函|信)?)/u.exec(
      command,
    )
  const ids = []
  if (target) {
    if (/邀请/u.test(target[0])) ids.push('event')
    else if (/访谈|采访|纪要/u.test(target[0])) ids.push('notes')
    else ids.push('web')
  }
  const style = command
    .slice(target?.[0].length || 0)
    .replace(/^[，,]?(?:写得|写|改得|改成|改|变得)?(?:再|更|稍微)?(?:改|写得)?/u, '')
    .replace(/(?:一些|一点|点|些)?(?:吧|儿|好吗|一下)?$/u, '')
  if (/^(?:亲切|温暖|温柔|口语化?|轻松|自然)$/u.test(style)) return { ids, tone: 'warm' }
  if (/^(?:正式|严谨|专业)$/u.test(style)) return { ids, tone: 'formal' }
  if (/^(?:短|精简|简洁|简短|缩短|简练)$/u.test(style)) return { ids, tone: 'short' }
  return null
}
function sampleText(id, tone) {
  const previous = tasks.get(id)?.history.at(-1)?.result
  const s = samples[id]
  if (tone === 'warm' || tone === 'formal') return s[tone]
  if (tone === 'short') {
    const step = s.drafts.indexOf(previous)
    return s.drafts[step < 0 ? 1 : Math.min(step + 1, 2)]
  }
  return previous === s.drafts[0] ? s.warm : s.drafts[0]
}
function finishChoice(note) {
  if (question) {
    $('#choices').replaceWith(Object.assign(document.createElement('p'), { textContent: note }))
    question = null
  }
}
function assign(request, ids) {
  const { text, origin, tone, example } = request
  const busy = ids.find((id) => tasks.get(id)?.current)
  if (busy) {
    say(samples[busy].name + '还在处理中。这次没有添加任务，等它完成后再试。')
    return
  }
  const changes = ids.map((id) => ({ id, result: sampleText(id, tone) }))
  const skipped = []
  for (const { id, result } of changes) {
    if (result === tasks.get(id)?.history.at(-1)?.result) skipped.push(samples[id].name)
    else enqueue(id, text, origin, result)
  }
  if (skipped.length) say(skipped.join('、') + '已经是这版示例了。可以试试换成更亲切或更正式的语气。')
  if (!example) target(null)
  advance()
  cards()
}
function submit(text, example = false) {
  if (!text.trim()) return
  finishChoice('已跳过这条请求。')
  const origin = say(text, true)
  if (!example) {
    field.value = ''
    setInput()
  }
  if (/^(现在|目前)?(任务)?进度|^现在怎么样|^做到哪|^有几个任务/.test(text)) {
    say([...tasks.values()].map((t) => samples[t.id].name + ' · ' + label(t)).join('\n'))
  } else {
    const plan = parse(text)
    if (!plan)
      say('这条没有执行。试试“访谈更正式一点”，或点下方示例。想一次改两份，可以说“官网和访谈都改短”。')
    else {
      const { ids, tone } = plan
      const request = { text, origin, tone, example }
      const conflict = !example && pinned && ids.length && !ids.includes(pinned)
      if (conflict || (!ids.length && !pinned)) {
        const options = conflict ? [pinned, ...ids] : [...tasks.keys()]
        const answer = say(conflict ? '和你选的任务不一致。要改哪一份？' : '想改哪一份？')
        question = { ...request, options }
        answer.firstChild.insertAdjacentHTML(
          'beforeend',
          '<div id="choices">' +
            options.map((id) => btn('choose', samples[id].name, `data-id="${id}"`)).join('') +
            btn('skip', '先不改') +
            '</div>',
        )
      } else assign(request, ids.length ? ids : [pinned])
    }
  }
  bottom()
}
function openPanel(next, title, body, footer = '') {
  view = next
  panel.className = next.kind
  panel.innerHTML =
    '<div class="panel-head"><h2 id="panel-title">' +
    title +
    '</h2>' +
    btn('close', icon('close'), 'aria-label="关闭" autofocus') +
    '</div>' +
    '<div class="panel-content">' +
    body +
    '</div>' +
    (footer ? '<div class="panel-actions">' + footer + '</div>' : '')
  if (!panel.open) panel.showModal()
  else panel.querySelector('[autofocus]').focus({ preventScroll: true })
}
function draftView(job) {
  return `<div class="version"><h3>第 ${job.version} 版</h3><p>${esc(job.result)}</p>
    <div class="source">你的原话</div><p class="quote">${esc(job.request)}</p>
    ${btn('locate', '回到这条消息' + icon('go'), `class="link" data-version="${job.version}"`)}</div>`
}
function showDetail(id, version = 0, confirm = null, prior = null) {
  const t = tasks.get(id)
  const s = samples[id]
  const job = t.history[version - 1] || t.history.at(-1)
  let html =
    '<div class="intro">' +
    art(id) +
    '<div><strong>' +
    s.name +
    '</strong>' +
    (prior
      ? '<span class="status">已取消</span>'
      : version
        ? '<span class="status">第 ' + version + ' 版</span>'
        : status(t)) +
    '</div></div>'
  if (prior) {
    html +=
      '<div class="pending"><h3>当时的要求</h3><p>' +
      esc(prior.request) +
      '</p></div><p>这次已取消，没有生成草稿。</p>'
    return openPanel(
      { kind: 'detail', id, prior },
      '历史记录',
      html,
      btn('latest', '查看当前进度', 'class="primary"'),
    )
  }
  let actions = ''
  if (!version && (t.current || t.cancelled)) {
    html +=
      '<div class="pending"><h3>本次要求</h3><p>' +
      esc((t.current || t.cancelled).request) +
      '</p></div>'
    if (confirm) {
      html += '<p class="warning">取消“' + s.name + '”的本次修改？已完成的版本会保留。</p>'
      actions += btn('keep', '继续处理') + btn('confirm-cancel', '确认取消', 'class="danger"')
    } else if (t.current) actions += btn('cancel', '取消任务', 'class="danger"')
    else actions += btn('retry', '重新执行', 'class="primary"')
  }
  if (job) {
    if (version && (job !== t.history.at(-1) || t.current || t.cancelled)) {
      html += btn('latest', '查看当前进度' + icon('next'), 'class="link"')
    }
    html += draftView(job)
    for (let i = job.version - 2; i >= 0; i--) {
      html +=
        '<details><summary>对比第 ' + (i + 1) + ' 版</summary>' + draftView(t.history[i]) + '</details>'
    }
  }
  html += '<details><summary>查看样例素材</summary><p>' + s.material + '</p></details>'
  html +=
    '<details><summary>处理记录</summary><p>本页用预写文案模拟一名执行者按提交顺序处理任务，未调用真实模型。</p>' +
    '<p>' +
    t.history.length +
    ' 版草稿已生成' +
    (t.current || t.cancelled ? '，最近一次' + label(t) : '') +
    '。</p></details>'
  if (!actions && !t.current && (!version || (job === t.history.at(-1) && !t.cancelled)))
    actions = btn('continue', '继续这项任务', 'class="primary"')
  openPanel({ kind: 'detail', id, version, confirm }, '任务详情', html, actions)
}
function handle(button) {
  const { action, id, version, example } = button.dataset
  if (example) return submit(button.textContent, true)
  if (!action) return
  switch (action) {
    case 'send':
      submit(field.value)
      field.focus()
      break
    case 'all':
      openPanel(
        { kind: 'all' },
        '全部任务',
        '<div id="all-list">' + [...tasks.values()].map(card).join('') + '</div>',
      )
      break
    case 'open': {
      const old = attempts.get(Number(button.dataset.seq))
      showDetail(
        id,
        Number(version) || 0,
        null,
        old?.cancelled && tasks.get(id).cancelled !== old ? old : null,
      )
      break
    }
    case 'close':
      panel.close()
      break
    case 'latest':
      showDetail(view.id)
      break
    case 'unpin':
      target(null)
      field.focus()
      break
    case 'continue':
      panel.close()
      target(view.id)
      field.focus()
      break
    case 'locate': {
      const origin = tasks.get(view.id).history[Number(version) - 1].origin
      panel.close()
      origin.scrollIntoView({ block: 'center' })
      origin.classList.add('highlight')
      setTimeout(() => origin.classList.remove('highlight'), 1800)
      break
    }
    case 'cancel':
      showDetail(view.id, 0, tasks.get(view.id).current)
      break
    case 'keep':
      showDetail(view.id)
      break
    case 'confirm-cancel':
      cancel(tasks.get(view.id))
      break
    case 'retry': {
      const t = tasks.get(view.id)
      const old = t.cancelled
      if (!old || t.current) break
      enqueue(t.id, old.request, old.origin, old.result)
      advance()
      cards()
      showDetail(t.id)
      bottom()
      break
    }
    case 'choose':
      if (question?.options.includes(id)) {
        const q = question
        finishChoice('已选择' + samples[id].name + '。')
        assign(q, [id])
        bottom()
      }
      break
    case 'skip':
      finishChoice('已跳过这条请求。')
      bottom()
      break
    case 'reset':
      openPanel(
        { kind: 'reset' },
        '重新体验？',
        '<p>清空本页的输入和改动，回到书店最初的两份草稿。</p>',
        btn('close', '保留现场') + btn('do-reset', '确认重置', 'class="primary"'),
      )
      break
    case 'do-reset':
      panel.close()
      reset()
      notice('已恢复最初的两份草稿')
      break
    case 'about':
      openPanel(
        { kind: 'about' },
        '一叙互动演示',
        '<p>在同一个对话框交代几件事。点“两份都改短”，看官网和访谈怎样排队，再打开任务卡对照新旧稿。</p>' +
          '<p>书店、访谈和文案都是虚构样例。页面只识别有限指令，使用预写结果，不会调用模型、读取文件或发送消息。</p>' +
          '<p>输入仅保留在当前页面。刷新或重新体验会清空改动，请勿填写敏感信息。</p>',
        btn('close', '继续体验', 'class="primary"'),
      )
      break
  }
}
document.addEventListener('click', (e) => {
  const button = e.target.closest('button')
  if (button) handle(button)
  if (e.target === panel) {
    const box = panel.getBoundingClientRect()
    if (e.clientX < box.left || e.clientY < box.top || e.clientX > box.right || e.clientY > box.bottom)
      panel.close()
  }
})
field.addEventListener('input', setInput)
field.addEventListener('keydown', (e) => {
  if (e.isComposing || e.keyCode === 229) return
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    if (!e.repeat) submit(field.value)
  } else if (e.key === 'Escape') target(null)
})
reset()
