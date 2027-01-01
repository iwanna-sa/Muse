import { Redirect } from 'expo-router';
import Navigation from '../ui/Navigation';
import { useSession } from '../ui/Session';

export default function Index() {
  const { welcomeOnLaunch } = useSession();
  return welcomeOnLaunch ? <Redirect href="/welcome" /> : <Navigation />;
}
