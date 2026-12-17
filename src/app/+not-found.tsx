import { Redirect } from 'expo-router';

// Unknown paths (for example when the web build is served from a file path)
// go back to the start, where the AuthGate picks the right home screen.
export default function NotFound() {
  return <Redirect href="/" />;
}
