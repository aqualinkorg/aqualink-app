import React, { Component, type PropsWithChildren } from 'react';
import ErrorPage from 'common/ErrorPage';

interface ErrorBoundaryState {
  hasError: boolean;
}

class ErrorBoundary extends Component<
  // biome-ignore lint/complexity/noBannedTypes: pre-existing, kept when switching from ESLint
  PropsWithChildren<{}>,
  ErrorBoundaryState
> {
  // biome-ignore lint/complexity/noBannedTypes: pre-existing, kept when switching from ESLint
  constructor(props: PropsWithChildren<{}>) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError = () => ({ hasError: true });

  render() {
    const { hasError } = this.state;
    const { children } = this.props;

    return hasError ? <ErrorPage /> : children;
  }
}

export default ErrorBoundary;
