import { Component } from 'react';
import { captureFrontendException } from '../../services/monitoring';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    captureFrontendException(error, { componentStack: errorInfo?.componentStack || '' });
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="shell not-found" role="alert">
          <span className="eyebrow">Application error</span>
          <h1>Something went wrong.</h1>
          <p>An unexpected error occurred. Refresh the page to continue learning.</p>
          <button
            type="button"
            className="button button-primary"
            onClick={() => window.location.reload()}
          >
            Reload LUMEN
          </button>
        </main>
      );
    }
    return this.props.children;
  }
}
