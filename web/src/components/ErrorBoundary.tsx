"use client";
import { Component, type ReactNode } from "react";
import { ErrorState } from "@/components/ui/States";

/** Ловит ошибки отрисовки экрана, чтобы не падало всё приложение */
export class ErrorBoundary extends Component<{ children: ReactNode; onBack?: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { console.error("Screen crashed:", e); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="flex h-full flex-col items-center justify-center bg-bg">
        <ErrorState text="Экран не открылся. Попробуйте ещё раз" onRetry={() => (this.props.onBack ? this.props.onBack() : this.setState({ failed: false }))} />
      </div>
    );
  }
}
