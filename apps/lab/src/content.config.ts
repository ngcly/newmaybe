import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { postSchema, fragmentSchema } from '@newmaybe/content/schemas';
import { publicEditions } from '@newmaybe/content/lab';

function selected(group: string) {
  const pattern = publicEditions()
    .filter((e) => e.id.startsWith(group + '/'))
    .map((e) => e.id.split('/')[1] + '.md');
  return glob({
    pattern: pattern.length ? pattern : ['__no_edition__.md'],
    base: '../../packages/content/' + group,
  });
}
export const collections = {
  posts: defineCollection({ loader: selected('posts'), schema: postSchema }),
  fragments: defineCollection({ loader: selected('fragments'), schema: fragmentSchema }),
};
