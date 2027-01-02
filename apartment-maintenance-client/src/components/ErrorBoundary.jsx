import { Component } from "react";

/** A screen that crashes says so, instead of leaving the page blank. */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.error(error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="empty error" role="alert">
        <strong>This screen could not be shown.</strong>
        <button type="button" className="btn btn-secondary" onClick={() => window.location.reload()}>Reload</button>
      </div>
    );
  }
}
