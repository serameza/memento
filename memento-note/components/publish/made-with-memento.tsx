import { SOURCE_CODE_URL } from '@/lib/project-links'

/** Line at the foot of a published page: « Memento · Written with Memento ». */
export function MadeWithMemento({ label }: { label: string }) {
  return (
    <div className="article-cta">
      <p className="article-cta-text">
        <span className="article-cta-mark">Memento</span>
        {SOURCE_CODE_URL ? <a href={SOURCE_CODE_URL}>{label}</a> : <span>{label}</span>}
      </p>
    </div>
  )
}
