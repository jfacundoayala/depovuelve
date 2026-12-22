import { Component, type ReactNode } from "react";

type Props = {
  children: ReactNode;
  texto?: string;
  /** Cuando cambia, se vuelve a intentar: por ejemplo, al pasar a otra pantalla. */
  clave?: string;
};

/** Si algo adentro falla al cargar o al dibujarse, un aviso con «Recargar» en vez de la pantalla en blanco. */
export class LimiteDeError extends Component<Props, { fallo: boolean }> {
  state = { fallo: false };

  static getDerivedStateFromError() {
    return { fallo: true };
  }

  componentDidUpdate(antes: Props) {
    if (this.state.fallo && antes.clave !== this.props.clave) this.setState({ fallo: false });
  }

  render() {
    if (!this.state.fallo) return this.props.children;
    return (
      <div className="px-6 py-16 text-center" role="alert">
        <p>{this.props.texto ?? "No pudimos mostrar esta pantalla. Puede que haya una versión nueva de la web."}</p>
        <button type="button" className="mt-5" onClick={() => window.location.reload()}>
          Recargar
        </button>
      </div>
    );
  }
}
