document.addEventListener('DOMContentLoaded', () => {
  const links = document.querySelectorAll('.main-nav a')
  links.forEach((link) => {
    link.addEventListener('click', (event) => {
      event.preventDefault()
      const targetId = link.getAttribute('href').slice(1)
      const targetElement = document.getElementById(targetId)
      if (targetElement) {
        targetElement.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
    })
  })

  const createButton = document.getElementById('create-room')
  const joinButton = document.getElementById('join-room')
  const userNameInput = document.getElementById('user-name')
  const generatedCode = document.getElementById('generated-code')
  const joinCodeInput = document.getElementById('join-code')
  const joinResult = document.getElementById('join-result')
  const chatRoom = document.getElementById('chat-room')
  const roomCodeText = document.getElementById('room-code')
  const roomOwnerText = document.getElementById('room-owner-text')
  const chatMessages = document.getElementById('chat-messages')
  const chatInput = document.getElementById('chat-input')
  const sendButton = document.getElementById('send-message')
  const responseElement = document.getElementById('form-response')

  const localRooms = {}
  let currentRoom = null
  let currentName = null
  let pollInterval = null

  function generateCodeFromName(name) {
    let hash = 0
    for (let i = 0; i < name.length; i += 1) {
      hash = (hash * 31 + name.charCodeAt(i)) % 10000000
    }
    return String(hash).padStart(7, '0')
  }

  function saveAccount(name, code) {
    localStorage.setItem('conversaProAccount', JSON.stringify({ name, code }))
  }

  function loadAccount() {
    const raw = localStorage.getItem('conversaProAccount')
    if (!raw) return null
    try {
      return JSON.parse(raw)
    } catch {
      return null
    }
  }

  function updateCodeDisplay(name) {
    if (!generatedCode) return null
    const trimmed = name.trim()
    if (!trimmed) {
      generatedCode.textContent = '-'
      return null
    }
    const code = generateCodeFromName(trimmed)
    generatedCode.textContent = code
    saveAccount(trimmed, code)
    return code
  }

  const savedAccount = loadAccount()
  if (savedAccount && userNameInput) {
    userNameInput.value = savedAccount.name
    generatedCode.textContent = savedAccount.code
  }

  if (userNameInput) {
    userNameInput.addEventListener('input', () => {
      updateCodeDisplay(userNameInput.value)
    })
  }

  function setAccessMessage(text, isError = false) {
    if (!joinResult) return
    joinResult.textContent = text
    joinResult.className = isError ? 'access-result error' : 'access-result'
  }

  function setFormMessage(text, isError = false) {
    if (!responseElement) return
    responseElement.textContent = text
    responseElement.className = isError ? 'form-response error' : 'form-response success'
  }

  function showChatRoom(code, owner) {
    if (!chatRoom || !roomCodeText || !roomOwnerText) return
    currentRoom = code
    chatRoom.classList.remove('hidden')
    roomCodeText.textContent = code
    roomOwnerText.textContent = owner ? 'Você é o dono dessa sala.' : 'Você entrou na sala com o código do dono.'
    if (chatInput) chatInput.focus()
    startPolling()
  }

  function renderMessages(messages) {
    if (!chatMessages) return
    const html = messages
      .map((message) => {
        const type = message.name === currentName ? 'outgoing' : 'incoming'
        return `
          <div class="message ${type}">
            <span class="message-author">${message.name}</span>
            <p>${message.text}</p>
          </div>
        `
      })
      .join('')
    chatMessages.innerHTML = html
    chatMessages.scrollTop = chatMessages.scrollHeight
  }

  function generateLocalCode() {
    const digits = '0123456789'
    let code = ''
    for (let i = 0; i < 7; i += 1) {
      code += digits[Math.floor(Math.random() * digits.length)]
    }
    return code
  }

  async function fetchJson(url, options) {
    try {
      const response = await fetch(url, options)
      if (!response.ok) {
        return null
      }
      return await response.json()
    } catch (error) {
      return null
    }
  }

  async function loadMessages() {
    if (!currentRoom) return
    const data = await fetchJson(`/room/${currentRoom}/messages`)
    if (data && data.messages) {
      renderMessages(data.messages)
      return
    }

    if (localRooms[currentRoom]) {
      renderMessages(localRooms[currentRoom].messages)
    }
  }

  function startPolling() {
    if (pollInterval) clearInterval(pollInterval)
    pollInterval = window.setInterval(loadMessages, 2500)
    loadMessages()
  }

  async function createRoom() {
    if (!userNameInput || !generatedCode) return
    const name = userNameInput.value.trim()
    const code = generatedCode.textContent.trim()
    if (!name || code === '-' || code.length !== 7) {
      setAccessMessage('Digite seu nome válido para ativar a sala.', true)
      return
    }

    saveAccount(name, code)
    createButton.disabled = true
    createButton.textContent = 'Ativando...'

    const body = new URLSearchParams({ name, code })
    const data = await fetchJson('/room/create', {
      method: 'POST',
      body,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    })

    if (data && data.code) {
      currentName = name
      setAccessMessage(`Sala ativada! Código fixo: ${data.code}.`)
      showChatRoom(data.code, true)
    } else {
      localRooms[code] = {
        owner: name,
        messages: [{ name: 'Sistema', text: `Sala local criada. Código ${code}.` }],
      }
      currentName = name
      setAccessMessage(`Servidor indisponível. Sala local criada com código ${code}.`)
      showChatRoom(code, true)
    }

    createButton.disabled = false
    createButton.textContent = 'Ativar sala'
  }

  async function joinRoom() {
    if (!userNameInput || !joinCodeInput) return
    const name = userNameInput.value.trim()
    const code = joinCodeInput.value.trim()
    if (!name || !code || code.length !== 7) {
      setAccessMessage('Informe seu nome e um código de 7 dígitos.', true)
      return
    }

    joinButton.disabled = true
    joinButton.textContent = 'Entrando...'

    const body = new URLSearchParams({ name, code })
    const data = await fetchJson('/room/join', {
      method: 'POST',
      body,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    })

    if (data && data.status === 'success') {
      currentName = name
      setAccessMessage(`Você entrou na sala ${code}.`)
      showChatRoom(code, false)
    } else if (localRooms[code]) {
      currentName = name
      setAccessMessage(`Você entrou na sala local ${code}.`)
      showChatRoom(code, false)
    } else {
      setAccessMessage('Código inválido ou servidor offline.', true)
    }

    joinButton.disabled = false
    joinButton.textContent = 'Entrar na sala'
  }

  async function sendMessage() {
    if (!currentRoom || !chatInput || !chatInput.value.trim()) return
    const text = chatInput.value.trim()
    const body = new URLSearchParams({ name: currentName, text })
    const data = await fetchJson(`/room/${currentRoom}/send`, {
      method: 'POST',
      body,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    })

    if (data && data.status === 'success') {
      chatInput.value = ''
      loadMessages()
      return
    }

    if (localRooms[currentRoom]) {
      localRooms[currentRoom].messages.push({ name: currentName, text })
      chatInput.value = ''
      renderMessages(localRooms[currentRoom].messages)
    }
  }

  if (createButton) createButton.addEventListener('click', createRoom)
  if (joinButton) joinButton.addEventListener('click', joinRoom)
  if (sendButton) sendButton.addEventListener('click', sendMessage)

  if (chatInput) {
    chatInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault()
        sendMessage()
      }
    })
  }

  const form = document.getElementById('contact-form')
  if (form) {
    form.addEventListener('submit', async (event) => {
      event.preventDefault()
      const submitButton = form.querySelector('button[type="submit"]')
      if (!submitButton) return

      submitButton.disabled = true
      submitButton.textContent = 'Enviando...'

      const formData = new FormData(form)
      const body = new URLSearchParams()
      formData.forEach((value, key) => body.append(key, String(value)))

      const result = await fetchJson('/contact', {
        method: 'POST',
        body,
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      })

      if (result && result.message) {
        setFormMessage(result.message)
      } else {
        setFormMessage('Erro ao enviar. Tente novamente mais tarde.', true)
      }

      submitButton.disabled = false
      submitButton.textContent = 'Enviar mensagem'
    })
  }
})
