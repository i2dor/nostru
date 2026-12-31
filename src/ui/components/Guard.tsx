import { Component, type ReactNode } from 'react';

interface Props {
  what?: string;                                  // "This post", "This screen"
  small?: boolean;                                // one line, for a row in a list
  again?: string;                                 // tries once more when this changes
  children: ReactNode;
  instead?: (tryAgain: () => void) => ReactNode;  // something else in its place
}

// Without this, one thing that cannot be drawn takes everything else on the page with it
export class Guard extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() { return { failed: true }; }

  componentDidUpdate(before: Props) {
    if (this.state.failed && before.again !== this.props.again) this.setState({ failed: false });
  }

  tryAgain = () => this.setState({ failed: false });

  render() {
    const { what = 'This', small, children, instead } = this.props;
    if (!this.state.failed) return children;
    if (instead) return instead(this.tryAgain);
    if (small) return <p className="px-4 py-2 text-xs italic text-zinc-400">{what} cannot be shown.</p>;
    return (
      <div role="alert" className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
        <p className="text-sm">{what} cannot be shown.</p>
        <button type="button" onClick={this.tryAgain} className="rounded-lg bg-accent px-3 py-1.5 text-xs text-white hover:bg-accent/90">Try again</button>
      </div>
    );
  }
}
