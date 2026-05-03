import readmeSource from '../../README.md?raw';

export function ReadmePage() {
  return (
    <div className="readme-page">
      <pre className="readme-body">{readmeSource}</pre>
    </div>
  );
}
