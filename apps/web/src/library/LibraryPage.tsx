import { useQuery } from '@tanstack/react-query';
import { bookMeta, where } from '@tarkeeb/core';
import { type CSSProperties, useState } from 'react';
import { Link } from 'react-router';
import { api, type BankSlug, type BookSummary } from '../app/api.ts';
import shell from '../app/Shell.module.css';
import { buttonClass } from '../ui/Button.tsx';
import { Icon } from '../ui/Icon.tsx';
import { PageHeader } from '../ui/PageHeader.tsx';
import { DEPLOYS } from '../whats-new/deploys.ts';
import { hasUnseen, seenId } from '../whats-new/seen.ts';
import { AccountMenu } from './AccountMenu.tsx';
import {
  continueBook,
  openAt,
  percentDone,
  sentenceHref,
  statusText,
  useBooks,
  useProgress,
} from './books.ts';
import styles from './LibraryPage.module.css';
import { ProgressBar } from './ProgressBar.tsx';

const BANKS: { slug: BankSlug; ar: string; en: string }[] = [
  { slug: 'isms', ar: 'أسماء', en: 'Isms' },
  { slug: 'verbs', ar: 'أفعال', en: 'Verbs' },
  { slug: 'particles', ar: 'حروف', en: 'Particles' },
];

/** Entrance order (Book flow motion, "Library"): each step waits one stagger. */
const step = (i: number) => ({ '--i': i }) as CSSProperties;

/**
 * The Library (Book flow, frame A): where a learner lands after signing in. Continue opens the
 * editor where they left off; a book card opens that book where they were in it; the vocab tiles
 * open the banks.
 */
export function LibraryPage() {
  const books = useBooks();
  const counts = useQuery({ queryKey: ['vocab', 'counts'], queryFn: api.vocabCounts });
  const cont = books.data ? continueBook(books.data) : null;
  // Read on each visit: the Library remounts after What's new marks the newest deploy as seen.
  const [unseen] = useState(() => hasUnseen(DEPLOYS, seenId()));

  return (
    <div className="m-fade">
      <PageHeader className={styles.bar} rowClassName={styles.barRow}>
        <span className={styles.brand}>
          <span lang="ar" className={styles.brandAr}>
            تركيب
          </span>
          <span className={styles.brandEn}>Tarkeeb</span>
        </span>
        <nav aria-label="Library shortcuts" className={styles.tools}>
          <Link
            to="/whats-new"
            state={{ from: 'library' }}
            className={buttonClass('secondary', false, styles.barLink)}
          >
            <Icon name="news" />
            What’s new
            {unseen && (
              <>
                <span aria-hidden="true" className={styles.unseen} />
                <span className="visually-hidden">(new changes)</span>
              </>
            )}
          </Link>
          <Link
            to="/vocab/isms"
            state={{ from: 'library' }}
            aria-label="Vocab bank"
            className={buttonClass('secondary', false, styles.barLink)}
          >
            <Icon name="vocab" />
            <span>
              Vocab<span className={styles.wideLabel}> bank</span>
            </span>
          </Link>
          <Link
            to="/grammar"
            state={{ from: 'library' }}
            aria-label="Grammar map"
            className={buttonClass('secondary', false, styles.barLink)}
          >
            <Icon name="grammar" />
            <span>
              Grammar<span className={styles.wideLabel}> map</span>
            </span>
          </Link>
        </nav>
        <AccountMenu />
      </PageHeader>
      <main className={`${shell.workspace} ${styles.main}`}>
        <div className={styles.page}>
          <div className={`${styles.intro} ${styles.enter} m-line`} style={step(0)}>
            <h1 className={styles.title}>{cont?.started === false ? 'Welcome' : 'Welcome back'}</h1>
            <p className={styles.lede}>
              {cont?.started === false
                ? 'Start with the first book, or open another.'
                : 'Pick up where you left off, or open another book.'}
            </p>
          </div>
          {books.error && (
            <p className={shell.message}>Could not load the books: {books.error.message}</p>
          )}
          {books.data && books.data.length === 0 && (
            <p className={shell.message}>No books yet. Run `npm run db:seed`.</p>
          )}
          {cont && (
            <div className={`${styles.enter} m-line`} style={step(1)}>
              <ContinueCard book={cont.book} started={cont.started} />
            </div>
          )}
          {books.data && books.data.length > 0 && (
            <section aria-labelledby="books-h" className={styles.section}>
              <div className={`${styles.sectionHead} ${styles.enter} m-line`} style={step(2)}>
                <h2 id="books-h" className={styles.h2}>
                  Books
                </h2>
                <span className={styles.aside}>
                  {books.data.length} {books.data.length === 1 ? 'book' : 'books'}
                </span>
              </div>
              <div className={styles.bookGrid}>
                {books.data.map((b, i) => (
                  <div
                    key={b.slug}
                    className={`${styles.enter} m-line`}
                    style={step(3 + Math.min(i, 2))}
                  >
                    <BookCard book={b} />
                  </div>
                ))}
              </div>
            </section>
          )}
          <section aria-labelledby="vocab-h" className={styles.section}>
            <div className={`${styles.sectionHead} ${styles.enter} m-line`} style={step(5)}>
              <h2 id="vocab-h" className={styles.h2}>
                Vocab bank
              </h2>
              <span className={styles.aside}>Words you saved from your notes</span>
            </div>
            <div className={styles.vocabGrid}>
              {BANKS.map((v, i) => (
                <div key={v.slug} className={`${styles.enter} m-line`} style={step(6 + i)}>
                  <Link
                    to={`/vocab/${v.slug}`}
                    state={{ from: 'library' }}
                    className={`${styles.card} ${styles.vocabTile} m-press`}
                  >
                    <span className={styles.tileNames}>
                      <span lang="ar" className={styles.tileAr}>
                        {v.ar}
                      </span>
                      <span className={styles.tileEn}>{v.en}</span>
                    </span>
                    <span className={styles.tileCount}>
                      <span className={styles.count}>{counts.data?.[v.slug] ?? '–'}</span>
                      <span className={styles.countLabel}>entries</span>
                    </span>
                  </Link>
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

function ContinueCard({ book, started }: { book: BookSummary; started: boolean }) {
  const position = openAt(book);
  const place = where(book, position, book.sentenceCount);
  const sentence = useQuery({
    queryKey: ['sentence', book.slug, position],
    queryFn: () => api.sentence(book.slug, position),
  });
  const status = useProgress(book.slug).data?.statuses[position - 1];
  const statusWord =
    status === 'complete' ? 'complete' : status === 'in_progress' ? 'started' : 'not started';
  return (
    <section aria-label="Continue reading" className={`${styles.card} ${styles.continue}`}>
      <div className={styles.continueText}>
        <span className={styles.caption}>
          {started ? 'Continue where you left off' : 'Start here'}
        </span>
        {book.titleAr && (
          <span lang="ar" dir="rtl" className={styles.continueAr}>
            {book.titleAr}
          </span>
        )}
        {book.title && <span className={styles.continueEn}>{book.title}</span>}
        <span className={styles.small}>
          {place.phrase} · {place.line}
        </span>
        <span className={styles.progressRow}>
          <ProgressBar percent={percentDone(book)} />
          <span className={styles.progressText}>
            {book.doneCount} of {book.sentenceCount}{' '}
            {book.contents?.names.sentence.many ?? 'sentences'} done
          </span>
        </span>
        <Link
          to={sentenceHref(book.slug, position)}
          className={buttonClass('primary', false, styles.continueButton)}
        >
          {started ? 'Continue' : 'Start'}
          <Icon name="forward" />
        </Link>
      </div>
      <div className={styles.preview}>
        <p lang="ar" dir="rtl" className={styles.previewText}>
          {sentence.data?.sentence.text ?? ' '}
        </p>
        <span className={styles.previewCaption}>
          {place.title} · {statusWord}
        </span>
      </div>
    </section>
  );
}

function BookCard({ book }: { book: BookSummary }) {
  return (
    <Link
      to={sentenceHref(book.slug, openAt(book))}
      className={`${styles.card} ${styles.bookCard} m-press`}
    >
      <span aria-hidden="true" className={styles.cover}>
        <span lang="ar" dir="rtl" className={styles.coverText}>
          {book.titleAr ?? book.title ?? book.shortTitle}
        </span>
      </span>
      <span className={styles.bookText}>
        {/* A book with no English title is named by its Arabic one (never translated). */}
        {book.title ? (
          <span className={styles.bookTitle}>{book.title}</span>
        ) : (
          <span lang="ar" dir="rtl" className={styles.bookTitleAr}>
            {book.titleAr}
          </span>
        )}
        {book.author && <span className={styles.author}>{book.author}</span>}
        <span className={styles.small}>{bookMeta(book.contents, book.sentenceCount)}</span>
        <span className={styles.bookProgress}>
          <ProgressBar percent={percentDone(book)} />
          <span className={styles.progressText}>{statusText(book)}</span>
        </span>
      </span>
    </Link>
  );
}
