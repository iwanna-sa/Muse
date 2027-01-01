import { isLocalAccountMode } from '@muse/contracts';
import { connection } from 'next/server';
import Navigation from '../ui/Navigation';
import './navigation.css';

export default async function Home() {
  await connection();
  return <Navigation initial="/" publishedEnabled={process.env.MUSE_MEDIA_MODE === 'local-images'} localAccounts={isLocalAccountMode(process.env)} />;
}
