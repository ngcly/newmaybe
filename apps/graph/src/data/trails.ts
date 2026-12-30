import type { Edition } from '../lib/build-garden';
import type { Relation } from '../lib/graph-index';

const lake = 'posts/mourning_in_the_qingming_rain',
  story = 'posts/qingming_rain',
  alley = 'posts/rainy_alley_remembered',
  rain = 'fragments/240601-rain',
  road = 'posts/that_year_that_person_that_road',
  wind = 'excerpts/250701-rain';
const school = 'posts/the_end_of_youth',
  growth = 'notes/reflections_on_growth',
  windowSeat = 'posts/waiting_at_the_window',
  city = 'posts/random_notes_from_beijing_drifter',
  years = 'posts/two_years_of_longing';
const quiet = 'fragments/240620-quiet',
  letter = 'posts/ode_to_silence',
  scholar = 'posts/the_melancholic_scholar',
  stubborn = 'fragments/260709-stubborn',
  child = 'memories/personality_reflection',
  film = 'posts/reflections';

const quotes: Record<string, string> = {
  [lake]: '又是清明雨上，\n我伫立在湖边静静凝望。',
  [story]: '韩林，韩林，快出来见姐姐。',
  [alley]: '翻开旧书卷，\n斑驳字迹，\n依稀记得过往，',
  [rain]:
    '窗外的雨把城市洗得像一张还没写字的白纸。\n\n我忽然很想把今天空着，不做任何事，只是在雨声里坐着。',
  [road]: '而今我重走旧途，\n路还是那条路，\n\n风却不是你。',
  [wind]: '和风开绮陌，细雨润芳尘，东方晓日初升，北陆残烟乍敛。',
  [school]: '是的，我留恋，我不舍，更多的是我不知何去何从。',
  [growth]: '所谓成长，是你终于走出了年少时的迷雾，却发现自己已经站在了那个少年的对面。',
  [windowSeat]: '我看着窗外，眼里只有疲倦，只有悲叹，',
  [city]: '改变的是物人皆非事事休，不变的是一颗漂泊的心无处可安。',
  [years]: '有人说，有些东西既然忘不掉，那就深深地记住吧。',
  [quiet]:
    '有些事，要等到足够安静的夜里，才能在心里讲给自己听。不是秘密，只是还没准备好被语言触碰。',
  [letter]: '窗台上再叹未寄灰色信笺，\n写满了岁月沧海桑田。',
  [scholar]: '林鹰翔打开电脑，自然地登上 QQ，选择隐身状态。',
  [stubborn]: '我依然倔强，还是不愿向世俗低头，',
  [child]: '一直觉得自己的童年挺快乐的，虽然中间穿插了一些干农活的疲惫。',
  [film]: '平平淡淡，不温不火，这对我来说未尝不是一份难得的安逸。',
};
const titles: Record<string, string> = {
  [rain]: '窗外的雨',
  [wind]: '细雨润芳尘',
  [quiet]: '足够安静的夜里',
  [stubborn]: '我依然倔强',
};
function pair(
  a: string,
  b: string,
  kind: Relation['kind'],
  note: string,
  left = quotes[a],
  right = quotes[b],
): Relation {
  return { a, b, kind, note, anchors: [left, right] };
}
const oldPaper = '墨痕淡，纸泛黄，';
const blank = '窗外的雨把城市洗得像一张还没写字的白纸。';
const stop = (id: string, guide: string) => ({ id, guide });

export const edition: Edition = {
  // Zero-based positions in Study. Verify author, work, chapter and full quote before linking.
  chapters: { 'excerpts/250524-sing-dance': 55, [wind]: 64, 'excerpts/250908-fairy': 74 },
  picks: Object.fromEntries(
    Object.entries(quotes).map(([id, quote]) => [id, { quote, title: titles[id] }]),
  ),
  relations: [
    pair(
      lake,
      story,
      '呼应',
      '同一个清明，湖边既是独自凝望的地方，也是两个孩子最初相伴游玩的地方。',
      quotes[lake],
      '宁雨抬眼望去，一泓碧水微波荡漾，白堤边上风扶柳，几簇莲荷小江南。',
    ),
    pair(
      story,
      alley,
      '呼应',
      '一封信，一册书。两处泛黄的纸都留着旧人的字迹。',
      '看着那泛黄的信纸，韩林不觉间，双眼开始湿润。',
      oldPaper,
    ),
    pair(
      alley,
      rain,
      '对照',
      '一张纸留下旧字，一张纸还等着落笔。两篇都从雨写到了纸。',
      oldPaper,
      blank,
    ),
    pair(
      rain,
      road,
      '呼应',
      '把今天空着，给一句诗空出一行。两次停顿，一次在雨中，一次在风里。',
      '我忽然很想把今天空着，不做任何事，只是在雨声里坐着。',
    ),
    pair(alley, wind, '对照', '把「凄风」换作「和风」，雨的温度跟着变了。', '凄风阵阵，雨微凉。'),
    pair(
      school,
      growth,
      '回望',
      '离校时的茫然，遇上十二年后对少年自己的宽容。',
      quotes[school],
      '所谓成熟，是你不再责怪那个曾经笨拙的自己，因为那时的他并非不够努力，只是年少的眼睛，还看不清人生的路。',
    ),
    pair(
      growth,
      windowSeat,
      '回望',
      '一个人回头看年少的自己，另一个人望着车窗外。两篇都在问眼前的路往哪儿去。',
    ),
    pair(
      windowSeat,
      city,
      '呼应',
      '武汉车窗里的一刻，和北京一年多的日子，都写到身在异乡的陌生感。',
    ),
    pair(growth, years, '对照', '一篇选择记住过往，一篇试着原谅当年的自己。'),
    pair(quiet, letter, '呼应', '一句话还没准备好说，一封信已经写好却没有寄出。'),
    pair(letter, scholar, '对照', '诗里是窗台上的信，小说里是隐身的头像。两种媒介让沉默有了形状。'),
    pair(scholar, stubborn, '对照', '小说人物选择隐身，深夜的念头却把话直说出来。'),
    pair(stubborn, child, '回望', '两天之间，目光从眼前的倔强移向儿时的田野。'),
    pair(
      scholar,
      film,
      '对照',
      '同样在大学度过平淡的一天，小说写到失意，随笔里却读得到安逸。',
      '他从没想过事情会发生成这样，也从没想过自己会变成这样：曾经年少轻狂、白衣阳光，如今凡尘满身、苟过且过。',
    ),
  ],
  trails: [
    {
      slug: 'rain',
      title: '一场雨，十五年',
      entry: rain,
      question: '同样写雨，为什么有时想把一个名字留下，有时却想把今天空着？',
      stops: [
        stop(lake, '先看湖边站着的人。诗里没有说出名字，只写雨水怎样流进碑上的凿痕。'),
        stop(story, '两年后，同样的清明与湖边出现在一个故事里。这次从两个孩子第一次见面读起。'),
        stop(
          alley,
          '韩林读到一封泛黄的信。到了这首诗，留下旧字迹的变成了书卷。岔路上还有另一种风雨。',
        ),
        stop(
          rain,
          '《记忆里的雨巷》写到纸已泛黄。次年六月，仍然是雨天，眼前的纸上却还一个字也没有。',
        ),
        stop(road, '从想把今天空着，到重走一条旧路。再读末尾两行，留意那一行空白。'),
      ],
      branch: {
        from: alley,
        ...stop(wind, '拐出雨巷，听一听「细雨润芳尘」里的雨声。回到雨巷时，那阵风还凉吗？'),
      },
      ending: {
        lines: [
          { id: alley, quote: oldPaper },
          { id: rain, quote: blank },
          { id: road, quote: '风却不是你。' },
        ],
        next: years,
      },
    },
    {
      slug: 'leaving',
      title: '离开校园以后',
      entry: school,
      question: '毕业那天不知道去哪里的人，后来找到安放自己的地方了吗？',
      stops: [
        stop(school, '最后一堂课，教室里只剩零星几人。十二年后，站在校门口的少年会被怎样记起？'),
        stop(
          growth,
          '毕业时那句「不知何去何从」，在这里得到了迟来的回答。转读《两年的念》，还能看到更早的自己。',
        ),
        stop(windowSeat, '带着后来对自己的宽容，回到堵在武汉街头的那辆车上。窗外的城市有多陌生？'),
        stop(city, '从武汉的车窗到北京的生活，城市换了，找不到安放之处的感觉却留了下来。'),
      ],
      branch: {
        from: growth,
        ...stop(years, '忘不掉的东西，能不能干脆好好记住？带着这个问题回去读那段关于成长的笔记。'),
      },
    },
    {
      slug: 'night',
      title: '深夜独白',
      entry: quiet,
      question: '一句没有说出口的话，换一种体裁，会怎样说？',
      stops: [
        stop(quiet, '往回读十四年。诗中有一封没有寄出的信，沉默在那里有了形状。'),
        stop(
          letter,
          '从还没准备说的话，读到写完却没有寄出的信。窗台上的这封信，会等到收信的人吗？',
        ),
        stop(scholar, '从窗台移到电脑前，看林鹰翔选择了怎样的上线状态。岔路上是另一种大学生活。'),
        stop(
          stubborn,
          '把小说里选择隐身的人物，与武汉深夜这句直白的倔强放在一起。两种语气离得有多远？',
        ),
        stop(child, '两天后，目光移向童年。再想想开头那句「讲给自己听」。'),
      ],
      branch: {
        from: scholar,
        ...stop(film, '大学里寻常的一天，随笔与小说写出了不同的感受。听听两位叙述者的口气。'),
      },
    },
  ],
};
