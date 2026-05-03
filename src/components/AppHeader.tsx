import { useHashRoute } from '../hooks/useHashRoute';

export function AppHeader() {
  const hash = useHashRoute();

  const navActive = (prefix: string) => hash.startsWith(prefix);

  return (
    <header className="app-header">
      <a href="#/" className="app-logo">
        EmoPaint
      </a>
      <p className="app-header-tagline">
        Bio-signal → canvas. Session streams gaze & blendshapes into a seeded field renderer.
      </p>
      <nav className="app-nav" aria-label="Primary">
        <a
          href="#/what-painting-reveals"
          className={`app-nav-link${navActive('#/what-painting-reveals') ? ' app-nav-link--active' : ''}`}
        >
          What does the painting reveal?
        </a>
        <a href="#/emowall" className={`app-nav-link${navActive('#/emowall') ? ' app-nav-link--active' : ''}`}>
          EmoWall
        </a>
        <a href="#/readme" className={`app-nav-link${navActive('#/readme') ? ' app-nav-link--active' : ''}`}>
          Read Me
        </a>
        <a href="#/privacy" className={`app-nav-link${navActive('#/privacy') ? ' app-nav-link--active' : ''}`}>
          Privacy
        </a>
      </nav>
    </header>
  );
}
