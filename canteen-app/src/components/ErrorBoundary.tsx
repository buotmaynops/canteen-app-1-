import { Component } from 'react'
import type { ReactNode } from 'react'

interface State {
  message: string | null
}

// Shows runtime errors on screen so a bug never leaves a blank white page.
export default class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { message: null }

  static getDerivedStateFromError(error: unknown): State {
    return { message: error instanceof Error ? error.message : String(error) }
  }

  render() {
    if (this.state.message) {
      return (
        <div className="mx-auto max-w-xl p-6">
          <h1 className="text-xl font-bold text-red-700">Something went wrong</h1>
          <pre className="mt-3 whitespace-pre-wrap rounded bg-red-50 p-3 text-sm text-red-800">
            {this.state.message}
          </pre>
        </div>
      )
    }
    return this.props.children
  }
}
