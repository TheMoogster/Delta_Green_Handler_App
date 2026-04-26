import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { AppStateProvider } from './state/AppState'
import { PromptProvider } from './components/PromptDialog'
import './assets/main.css'

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <PromptProvider>
      <AppStateProvider>
        <App />
      </AppStateProvider>
    </PromptProvider>
  </React.StrictMode>
)
