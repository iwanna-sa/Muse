import type { Locale } from './index.ts';
import type { Screen } from './directory.ts';

export function stageName(screen: Screen, locale: Locale) {
  const th = locale === 'th';
  if (screen.stage === 'proposed') return th ? 'ข้อเสนอ · ยังไม่อนุมัติ' : 'Proposed · Not approved';
  if (screen.stage === 'future') return th ? 'แนวคิดในอนาคต' : 'Future concept';
  return screen.internal
    ? th
      ? 'P0 · เว็บภายใน'
      : 'P0 · Internal web'
    : th
      ? 'P0 · ข้อมูลจำลอง'
      : 'P0 · Mock data';
}
export function authText(locale: Locale) {
  return locale === 'th'
    ? {
        login: 'เข้าสู่ระบบ',
        signup: 'สมัครสมาชิก',
        google: 'ดำเนินการต่อด้วย Google',
        apple: 'ดำเนินการต่อด้วย Apple',
        magic: 'เข้าสู่ระบบโดยไม่ใช้รหัสผ่าน',
        or: 'หรือ',
        email: 'อีเมล',
        password: 'รหัสผ่าน',
        forgot: 'ลืมรหัสผ่าน?',
        tag: 'ไอเดียที่ใช่\nเริ่มต้นที่นี่',
        terms: 'เมื่อดำเนินการต่อ ถือว่าคุณยอมรับข้อกำหนดการใช้งาน และรับทราบนโยบายความเป็นส่วนตัว',
        show: 'แสดง',
        hide: 'ซ่อน',
        sample: 'ต้นแบบ · ข้อมูลตัวอย่าง',
        guest: 'เข้าชมโดยไม่เข้าสู่ระบบ',
        send: 'ส่งลิงก์ตัวอย่าง',
        name: 'ชื่อที่แสดง',
        sent: 'ตัวอย่างเท่านั้น ไม่มีการส่งอีเมล',
        consent: 'ยอมรับข้อกำหนดการใช้งาน',
      }
    : {
        login: 'Log in',
        signup: 'Sign up',
        google: 'Continue with Google',
        apple: 'Continue with Apple',
        magic: 'Log in without password',
        or: 'OR',
        email: 'Email',
        password: 'Password',
        forgot: 'Forgot your password?',
        tag: 'Your next design\nstarts here.',
        terms:
          'By continuing, you agree to the Terms of Service and acknowledge our Privacy Policy.',
        show: 'Show',
        hide: 'Hide',
        sample: 'Prototype · Sample credentials',
        guest: 'Browse as guest',
        send: 'Send sample link',
        name: 'Display name',
        sent: 'Preview only. No email was sent.',
        consent: 'Agree to the Terms of Service',
      };
}
export type Preview = {
  title?: string;
  note?: string;
  rows?: string[];
  fields?: [string, string][];
  choices?: string[];
  actions?: [string, string][];
  art?: number[];
  primary?: string;
  palette?: boolean;
};
export function preview(id: string, locale: Locale, variant?: string): Preview {
  const l = (en: string, th: string) => (locale === 'th' ? th : en);
  const mobile = l('Mobile', 'มือถือ'),
    minimal = l('Minimal', 'มินิมอล'),
    filters = l('Filters', 'ตัวกรอง'),
    credit = l(
      'Original fixture by Muse Studio · Preview only',
      'ภาพต้นฉบับโดย Muse Studio · สำหรับสาธิตเท่านั้น',
    );
  const filter: [string, string] = [filters, 'S13'];
  const tabs: [string, string][] = [
    [l('Collections', 'คอลเลกชัน'), 'S27'],
    [l('Projects', 'โปรเจกต์'), 'S29'],
    [l('Drafts', 'แบบร่าง'), 'S24'],
  ];
  const juniper = 'Juniper wellness',
    sora = 'Sora banking UI kit',
    project = 'Fridge app / V.2',
    quiet = 'Quiet interfaces';
  const creator: [string, string] = ['Muse Studio', 'S31'];
  const create: [string, string] = [l('New project', 'สร้างโปรเจกต์'), 'S28'];
  const palette = ['#F6F6F3', '#294D37', '#E6EEDC', '#DD5C3E', '#33332E'];
  switch (id) {
    case 'S05':
      return {
        title: l('What catches your eye?', 'คุณสนใจอะไรบ้าง'),
        note: l(
          'Choose a few interests. You can change them later.',
          'เลือกสิ่งที่คุณสนใจ เปลี่ยนได้ภายหลัง',
        ),
        choices: [
          mobile,
          'Web',
          minimal,
          l('Editorial', 'บทความ'),
          l('Productivity', 'การทำงาน'),
          l('Health', 'สุขภาพ'),
        ],
        art: [0, 1, 4],
        actions: [[l('Continue', 'ดำเนินการต่อ'), 'S06']],
      };
    case 'S07':
      return { title: l('From your circle.', 'ผลงานจากคนที่คุณติดตาม'), actions: [creator] };
    case 'S08':
      return { note: l('Most saved this week', 'บันทึกมากที่สุดสัปดาห์นี้'), actions: [[quiet, 'S27']] };
    case 'S09':
      return {
        title: l('A little direction.', 'เริ่มจากประเภทหน้าจอ'),
        actions: [
          ['Onboarding', 'S10'],
          ['Dashboard', 'S10'],
          [l('Search & discovery', 'ค้นหาและสำรวจ'), 'S11'],
        ],
      };
    case 'S10':
      return {
        actions: [
          filter,
          ['Onboarding', 'S05'],
          ['Dashboard', 'S12'],
          [l('Authentication', 'การเข้าสู่ระบบ'), 'S01'],
        ],
      };
    case 'S12':
      return { actions: [filter, [l('Templates', 'เทมเพลต'), 'S16']] };
    case 'S13':
      return {
        title: l('Make it a closer match.', 'กรองให้ตรงกับที่ต้องการ'),
        choices: [mobile, 'Web', 'Dashboard', minimal, 'Dark', 'Figma', 'React', 'UI kit'],
        actions: [[l('Show sample matches', 'ดูผลลัพธ์ตัวอย่าง'), 'S12']],
      };
    case 'S14':
      return {
        note: credit,
        rows: [
          'Mobile · Minimal · Light',
          l('A little breathing room in every screen.', 'เพิ่มพื้นที่พักสายตาให้ทุกหน้าจอ'),
        ],
        actions: [
          creator,
          [l('Open gallery', 'ดูภาพเต็มจอ'), 'S15'],
          [l('Comments', 'ความคิดเห็น'), 'S35'],
        ],
      };
    case 'S15':
      return { title: juniper, art: [0, 2, 4], note: credit };
    case 'S16':
      return {
        note: l('Editable templates for your next project.', 'เทมเพลตที่แก้ไขได้สำหรับโปรเจกต์ถัดไป'),
        actions: [filter, ['Figma', 'S17']],
      };
    case 'S17':
      return {
        note: credit,
        rows: [
          l('24 screens · Figma · Dark', '24 หน้าจอ · Figma · โหมดมืด'),
          l(
            'License example · CC BY 4.0 · Credit required',
            'ตัวอย่างใบอนุญาต · CC BY 4.0 · ต้องให้เครดิต',
          ),
        ],
        actions: [creator],
        primary: l('Preview license', 'ดูใบอนุญาตตัวอย่าง'),
      };
    case 'S18':
      return {
        note: l('Components, palettes, tokens and code.', 'คอมโพเนนต์ สี โทเคน และโค้ด'),
        actions: [filter, ['React', 'S19']],
      };
    case 'S19':
      return {
        note: credit,
        rows: [
          'React · TypeScript · MIT (Demo)',
          'export const radius = { sm: 8, md: 12, lg: 16 };',
          l('Keep the author and license notice.', 'เก็บชื่อผู้สร้างและข้อความใบอนุญาตไว้'),
        ],
        actions: [creator],
      };
    case 'S20':
      return {
        title: l('The quieter checkout', 'ชำระเงินได้ง่ายขึ้น'),
        note: l('6 min read · Muse Studio', 'อ่าน 6 นาที · Muse Studio'),
        rows: [
          l('Challenge · Users missed the final cost.', 'ปัญหา · ผู้ใช้ไม่เห็นยอดรวมก่อนยืนยัน'),
          l('Decision · Put totals above one clear action.', 'แนวทาง · แสดงยอดรวมเหนือปุ่มยืนยัน'),
          l('Outcome · One fewer decision at checkout.', 'ผลลัพธ์ · ลดการตัดสินใจหนึ่งขั้นตอน'),
        ],
        actions: [creator],
      };
    case 'S21':
      return {
        title: l('What would you like to share?', 'อยากแบ่งปันอะไร'),
        actions: [[l('Your drafts', 'ฉบับร่างของคุณ'), 'S24']],
      };
    case 'S22':
    case 'S23':
      return {
        title:
          id === 'S22'
            ? l('Give your idea a little context.', 'บอกเล่าที่มาของไอเดีย')
            : l('Share something worth building on.', 'แชร์ผลงานให้คนอื่นต่อยอด'),
        fields: [
          [
            l('Title', 'ชื่อ'),
            variant === 'study'
              ? l('The quieter checkout', 'ชำระเงินได้ง่ายขึ้น')
              : variant === 'resource'
                ? 'Tempo calendar'
                : id === 'S22'
                  ? juniper
                  : sora,
          ],
          [l('Description', 'คำอธิบาย'), l('A calmer interface.', 'หน้าจอที่สบายตา')],
          [l('Tags', 'แท็ก'), 'Minimal, Mobile'],
          [l('Original source', 'แหล่งที่มา'), 'studio.example.test'],
          [l('Credit', 'เครดิต'), 'Muse Studio'],
        ],
        choices: [l('Original work', 'ผลงานต้นฉบับ'), l('License checked', 'ตรวจใบอนุญาตแล้ว')],
        actions: [[l('Preview draft', 'ดูตัวอย่างฉบับร่าง'), 'S24']],
        art: [variant === 'study' ? 4 : variant === 'resource' ? 3 : id === 'S22' ? 0 : 1],
      };
    case 'S24':
      return {
        note: l('Your drafts are private.', 'มีเพียงคุณที่เห็นแบบร่าง'),
        actions: [
          [juniper, 'S22'],
          [sora, 'S23'],
          [l('The quieter checkout', 'ชำระเงินได้ง่ายขึ้น'), 'S20'],
        ],
        art: [0, 1, 4],
      };
    case 'S25':
      return {
        title: l('A place for your good ideas.', 'ที่เก็บไอเดียของคุณ'),
        actions: [...tabs, create],
        rows: [`${quiet} · 12`, `${project} · 8`],
        art: [0, 1, 2],
      };
    case 'S26':
      return {
        title: l('Choose a collection for Juniper wellness.', 'เลือกคอลเลกชันสำหรับ Juniper wellness'),
        fields: [[l('Find a collection', 'ค้นหาคอลเลกชัน'), '']],
        choices: [quiet, project, 'Everyday patterns'],
        primary: l('Save sample', 'บันทึกตัวอย่าง'),
      };
    case 'S27':
      return {
        title: quiet,
        note: l('Private · 12 references · Curated by you', 'ส่วนตัว · 12 รายการ · คัดสรรโดยคุณ'),
        fields: [[l('Collection name', 'ชื่อคอลเลกชัน'), quiet]],
        actions: tabs.slice(1),
        art: [0, 1, 2, 4, 5, 6],
      };
    case 'S28':
      return {
        title: l('Start with a little space.', 'พื้นที่ใหม่สำหรับไอเดีย'),
        fields: [
          [l('Project name', 'ชื่อโปรเจกต์'), project],
          [l('Description', 'คำอธิบาย'), l('A simple kitchen assistant.', 'ผู้ช่วยในครัว')],
          [l('Platform', 'แพลตฟอร์ม'), 'Android / iOS'],
          [l('Visibility', 'การมองเห็น'), l('Private', 'ส่วนตัว')],
        ],
        actions: [[l('Preview project', 'ดูตัวอย่างโปรเจกต์'), 'S29']],
      };
    case 'S29':
      return {
        title: project,
        note: l('Private · 8 references · Updated just now', 'ส่วนตัว · 8 รายการ · เพิ่งอัปเดต'),
        rows: [
          l(
            'Direction · Simple, welcoming and easy to scan.',
            'แนวทาง · เรียบง่าย เป็นกันเอง อ่านได้รวดเร็ว',
          ),
        ],
        actions: [
          [l('Moodboard', 'มู้ดบอร์ด'), 'S30'],
          [l('Edit project', 'แก้ไขโปรเจกต์'), 'S28'],
        ],
        art: [0, 3, 4],
      };
    case 'S30':
      return {
        title: l('A calmer everyday.', 'ทุกวันที่สงบขึ้น'),
        note: project,
        art: [0, 3, 4, 6, 7, 9],
        palette: true,
        primary: l('Preview export', 'ตัวอย่างการส่งออก'),
      };
    case 'S31':
      return {
        title: 'Muse Studio',
        note: l('Bangkok · Independent UI designer', 'กรุงเทพฯ · นักออกแบบ UI อิสระ'),
        primary: l('Follow', 'ติดตาม'),
        art: [0, 4, 1],
      };
    case 'S32':
      return {
        title: 'Nara Studio',
        note: l('Bangkok · Your portfolio, in progress.', 'กรุงเทพฯ · พอร์ตโฟลิโอของคุณ'),
        fields: [
          [l('Display name', 'ชื่อที่แสดง'), 'Nara Studio'],
          [
            l('Bio', 'แนะนำตัว'),
            l('Designing considered digital experiences.', 'ออกแบบประสบการณ์ดิจิทัล'),
          ],
        ],
        primary: l('Preview profile', 'ดูตัวอย่างโปรไฟล์'),
        art: [0, 4, 5],
      };
    case 'S33':
      return {
        title: l('Today', 'วันนี้'),
        actions: [
          [l('Nara saved Juniper · 12 min', 'Nara บันทึก Juniper · 12 นาที'), 'S14'],
          [l('Muse Studio replied · 1 h', 'Muse Studio ตอบกลับ · 1 ชม.'), 'S35'],
          [l('Sora review · Yesterday', 'ตรวจสอบ Sora · เมื่อวาน'), 'S17'],
        ],
      };
    case 'S34':
      return {
        title: l('Appearance and language', 'การแสดงผลและภาษา'),
        choices: [l('Notifications', 'แจ้งเตือน'), l('Private profile', 'โปรไฟล์ส่วนตัว')],
        rows: [l('Blocked accounts · 0', 'บัญชีที่บล็อก · 0')],
      };
    case 'S35':
      return {
        title: juniper,
        rows: [
          l('Nara · Thoughtful use of whitespace.', 'Nara · ใช้พื้นที่ว่างได้ดี'),
          l('Muse Studio · Thank you!', 'Muse Studio · ขอบคุณมาก'),
          l('Kado · Love the green.', 'Kado · ชอบสีเขียว'),
        ],
        fields: [[l('Your comment', 'ความคิดเห็นของคุณ'), '']],
        primary: l('Preview comment', 'ตัวอย่างความคิดเห็น'),
      };
    case 'S36':
      return {
        title: l('What needs attention?', 'ต้องการรายงานเรื่องใด'),
        choices: [
          l('Missing credit', 'ไม่มีเครดิต'),
          l('Harassment', 'การคุกคาม'),
          l('Spam', 'สแปม'),
          l('Block creator', 'บล็อกครีเอเตอร์'),
        ],
        fields: [[l('Additional context', 'รายละเอียดเพิ่มเติม'), '']],
        primary: l('Review report', 'ตรวจสอบรายงาน'),
      };
    case 'S37':
      return {
        rows: [palette.slice(1, 3).join(' · '), 'Inter · 14 / 20 / 28 px', 'Spacing 8 · Radius 12'],
        art: [0],
        palette: true,
      };
    case 'S38':
      return { art: [0, 1], rows: ['Juniper · Light · Wellness', 'Sora · Dark · Finance'] };
    case 'S39':
      return {
        art: [1],
        fields: [
          ['Radius', '12 px'],
          ['Accent', '#D0F08B'],
        ],
      };
    case 'S40':
      return {
        actions: [
          ['01 / Muse', 'S01'],
          [`02 / ${authText(locale).login}`, 'S02'],
          [`03 / ${l('Discover', 'ค้นพบ')}`, 'S06'],
        ],
      };
    case 'S41':
    case 'S42':
      return {
        title: id === 'S41' ? project : sora,
        art: id === 'S41' ? [0, 1, 2] : [1],
        choices: [l('Layers', 'เลเยอร์'), l('Grid', 'กริด')],
        rows: ['Canvas · 390 × 844', 'Radius · 12 px'],
      };
    case 'S43':
      return {
        rows: ['React / TSX', 'const theme = { radius: 12, spacing: 8 };', 'MIT · Muse Studio'],
      };
    case 'S44':
      return {
        art: [0],
        choices: [l('Permission to use this example', 'มีสิทธิ์ใช้ภาพตัวอย่างนี้')],
        note: l('No image is uploaded.', 'ไม่มีการอัปโหลดรูปภาพ'),
      };
    case 'S45':
      return {
        art: [1],
        rows: [
          l('Simulated estimate · Human review required', 'ผลจำลอง · ต้องตรวจสอบโดยผู้ใช้'),
          '#D0F08B · 8 px',
        ],
      };
    case 'S46':
      return {
        choices: [minimal, mobile, l('Recommendations', 'คำแนะนำ')],
        note: l('Based on interests you select.', 'อ้างอิงจากความสนใจที่เลือก'),
      };
    case 'S47':
      return {
        fields: [[l('Invite by email', 'เชิญทางอีเมล'), 'teammate@example.test']],
        choices: [l('Viewer', 'ผู้ชม'), l('Editor', 'ผู้แก้ไข')],
      };
    case 'S48':
      return {
        title: l('Review queue · 3 reports', 'คิวตรวจสอบ · 3 รายงาน'),
        rows: [
          l('Juniper · Missing credit · Pending', 'Juniper · ไม่มีเครดิต · รอตรวจ'),
          l('Sora · Repeated links · 2 reports', 'Sora · ลิงก์ซ้ำ · 2 รายงาน'),
        ],
        note: credit,
        primary: l('Review evidence', 'ตรวจหลักฐาน'),
      };
    case 'S49':
      return {
        fields: [
          [l('Source', 'แหล่งที่มา'), 'Muse Studio'],
          ['URL', 'catalog.example.test'],
          [l('Mapping', 'จับคู่ข้อมูล'), 'Title → title · Creator → credit'],
        ],
        choices: [l('Permission checked', 'ตรวจสิทธิ์แล้ว')],
      };
    case 'S50':
      return {
        rows: [
          l('Muse Studio · Approved', 'Muse Studio · อนุมัติแล้ว'),
          l('Community · Review required', 'ชุมชน · ต้องตรวจสอบ'),
          l('Legacy · Paused', 'แหล่งเดิม · พักใช้งาน'),
        ],
      };
    case 'S51':
      return {
        rows: [credit, l('License unknown · Keep pending', 'ยังไม่ทราบใบอนุญาต · รอหลักฐาน')],
        fields: [[l('Attribution', 'การให้เครดิต'), 'Muse Studio']],
      };
    case 'S52':
      return {
        title: l('Possible duplicate', 'อาจซ้ำกัน'),
        art: [0, 0],
        fields: [[l('Title & tags', 'ชื่อและแท็ก'), 'Juniper / Minimal / Health']],
      };
    case 'S53':
      return {
        rows: [
          l('DEMO-003 · 2 duplicates', 'DEMO-003 · ซ้ำ 2 รายการ'),
          l('DEMO-002 · Canceled', 'DEMO-002 · ยกเลิกแล้ว'),
          l('DEMO-001 · 5 reviewed', 'DEMO-001 · ตรวจแล้ว 5 รายการ'),
        ],
      };
    default:
      return {};
  }
}
