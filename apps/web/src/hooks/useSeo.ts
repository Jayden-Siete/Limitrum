import { useEffect } from 'react';

const SITE = 'https://limitrum.com';

type MetaRecord = {
  element: Element;
  attribute: string | null;
  value: string | null;
  created: boolean;
};

type SeoOptions = {
  title: string;
  description: string;
  path: string;
  type?: 'website' | 'article';
  image?: string;
  imageAlt?: string;
  jsonLd?: string;
  publishedTime?: string;
  modifiedTime?: string;
  noindex?: boolean;
};

export function useSeo(options: SeoOptions) {
  const {
    title,
    description,
    path,
    type = 'website',
    image,
    imageAlt,
    jsonLd,
    publishedTime,
    modifiedTime,
    noindex,
  } = options;

  useEffect(() => {
    const originalTitle = document.title;
    const records: MetaRecord[] = [];

    const remember = (element: Element, attribute: string | null, value: string | null, created: boolean) => {
      records.push({ element, attribute, value, created });
    };

    const setMeta = (attr: 'name' | 'property', key: string, content: string) => {
      const selector = `meta[${attr}="${key}"]`;
      let element = document.head.querySelector<HTMLMetaElement>(selector);
      const created = !element;
      if (!element) {
        element = document.createElement('meta');
        element.setAttribute(attr, key);
        document.head.appendChild(element);
      }
      remember(element, 'content', element.getAttribute('content'), created);
      element.setAttribute('content', content);
    };

    const setLink = (rel: string, href: string) => {
      const selector = `link[rel="${rel}"]`;
      let element = document.head.querySelector<HTMLLinkElement>(selector);
      const created = !element;
      if (!element) {
        element = document.createElement('link');
        element.setAttribute('rel', rel);
        document.head.appendChild(element);
      }
      remember(element, 'href', element.getAttribute('href'), created);
      element.setAttribute('href', href);
    };

    const absolute = (value: string) =>
      value.startsWith('http') ? value : `${SITE}${value.startsWith('/') ? '' : '/'}${value}`;

    document.title = title;
    setMeta('name', 'description', description);
    setMeta('property', 'og:title', title);
    setMeta('property', 'og:description', description);
    setMeta('property', 'og:type', type);
    setMeta('property', 'og:url', `${SITE}${path}`);
    if (image) {
      setMeta('property', 'og:image', absolute(image));
      setMeta('property', 'og:image:alt', imageAlt ?? title);
    }
    setMeta('name', 'twitter:title', title);
    setMeta('name', 'twitter:description', description);
    if (image) {
      setMeta('name', 'twitter:image', absolute(image));
      setMeta('name', 'twitter:image:alt', imageAlt ?? title);
    }
    setLink('canonical', `${SITE}${path}`);
    if (jsonLd) {
      let script = document.getElementById('structured-data') as HTMLScriptElement | null;
      const created = !script;
      if (!script) {
        script = document.createElement('script');
        script.type = 'application/ld+json';
        script.id = 'structured-data';
        document.head.appendChild(script);
      }
      remember(script, null, script.textContent, created);
      script.textContent = jsonLd;
    }
    if (publishedTime) setMeta('property', 'article:published_time', publishedTime);
    if (modifiedTime) setMeta('property', 'article:modified_time', modifiedTime);
    if (noindex) setMeta('name', 'robots', 'noindex, follow');

    return () => {
      document.title = originalTitle;
      for (const record of records) {
        if (record.created) {
          record.element.remove();
        } else if (record.attribute) {
          record.element.setAttribute(record.attribute, record.value ?? '');
        } else if (record.element instanceof HTMLScriptElement) {
          record.element.textContent = record.value ?? '';
        } else if (record.value === null) {
          record.element.remove();
        }
      }
    };
  }, [title, description, path, type, image, imageAlt, jsonLd, publishedTime, modifiedTime, noindex]);
}