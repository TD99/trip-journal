// Keeps a part of the app that fails from taking the rest with it. This is only the catching; what is
// shown instead is in Guard.tsx. React has no hook for it, hence the one class here.
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { triesSoFar } from '../domain/failures.ts';

export interface Caught {
  error: unknown;
  /** Where in the tree, as React tells it. */
  where?: string;
  /** How often in a row trying again has not helped. */
  tries: number;
  retry: () => void;
}

interface Props {
  /** Changing it starts afresh: what failed on one page says nothing about the next. */
  on?: string;
  fallback: (caught: Caught) => ReactNode;
  children: ReactNode;
}

interface State {
  failed: boolean;
  error: unknown;
  where?: string;
  tries: number;
  on?: string;
}

export class Boundary extends Component<Props, State> {
  state: State = { failed: false, error: null, tries: 0, on: this.props.on };
  private retriedAt = 0;

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { failed: true, error };
  }

  static getDerivedStateFromProps({ on }: Props, state: State): Partial<State> | null {
    return on === state.on ? null : { failed: false, error: null, where: undefined, tries: 0, on };
  }

  // React has already written the error itself to the console.
  componentDidCatch(_: unknown, { componentStack }: ErrorInfo) {
    this.setState(({ tries }) => ({ where: componentStack ?? undefined, tries: triesSoFar(tries, this.retriedAt, Date.now()) }));
  }

  retry = () => {
    this.retriedAt = Date.now();
    this.setState(({ tries }) => ({ failed: false, error: null, where: undefined, tries: tries + 1 }));
  };

  render() {
    const { failed, error, where, tries } = this.state;
    return failed ? this.props.fallback({ error, where, tries, retry: this.retry }) : this.props.children;
  }
}
