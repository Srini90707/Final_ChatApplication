import React, { Component, ErrorInfo, ReactNode } from 'react'
import { AlertCircle, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
  error?: Error
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
  }

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error }
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo)
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: undefined })
    window.location.reload()
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center p-6 text-center bg-background">
          <div className="p-4 bg-destructive/10 text-destructive rounded-full mb-4">
            <AlertCircle className="w-10 h-10" />
          </div>
          <h1 className="text-2xl font-bold text-foreground">Something went wrong</h1>
          <p className="mt-2 text-sm text-muted-foreground max-w-md">
            An unexpected error occurred in the application view. Please reload the page or return to the dashboard.
          </p>
          {this.state.error?.message && (
            <pre className="mt-4 p-3 rounded-lg bg-muted text-xs text-muted-foreground max-w-lg overflow-x-auto text-left">
              {this.state.error.message}
            </pre>
          )}
          <Button onClick={this.handleReset} className="mt-6 gap-2">
            <RefreshCw className="w-4 h-4" />
            Reload Page
          </Button>
        </div>
      )
    }

    return this.props.children
  }
}
