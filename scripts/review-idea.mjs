import { writeFileSync } from 'node:fs';
import { postgres } from './auth-postgres.mjs';

const [action, id, version, output, ...rest] = process.argv.slice(2);
const usage = 'Use queue, inspect UUID VERSION NEW.webp, or approve|reject|remove UUID VERSION.';
if (action === 'queue' && !id) {
  console.log(postgres(`SELECT row_to_json(q) FROM (
    SELECT id, version, title, submitted_at FROM muse_content.idea_review_queue
    ORDER BY submitted_at,id LIMIT 50) q;`));
} else {
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id ?? '') ||
      !/^[1-9][0-9]{0,9}$/.test(version ?? '') || Number(version)>2147483647 || rest.length) {
    throw Error(usage);
  }
  if (action === 'inspect' && output?.endsWith('.webp')) {
    const row = postgres(`SELECT json_build_object('title',q.title,'description',q.description,
      'credit',q.credit,'rights',q.rights,'thumbnail',encode(i.thumbnail,'base64'))
      FROM muse_content.idea_review_queue q
      JOIN muse_content.media m ON (m.post_id,m.version)=(q.id,q.version)
      JOIN muse_content.local_images i ON i.media_id=m.id
      WHERE q.id='${id}' AND q.version=${version} AND m.position=0 AND m.scan_state='cleared';`);
    if (!row) throw Error('No pending submission with a cleared image at this version.');
    const {thumbnail,...metadata} = JSON.parse(row);
    writeFileSync(output,Buffer.from(thumbnail,'base64'),{flag:'wx',mode:0o600});
    console.log(JSON.stringify(metadata));
  } else if (['approve','reject','remove'].includes(action) && !output) {
    postgres(`SELECT muse_content.decide_idea('${id}',${version},'${action}');`);
    console.log(`${action} recorded for ${id} version ${version}`);
  } else throw Error(usage);
}
