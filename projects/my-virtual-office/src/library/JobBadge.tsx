import { STAGES } from './classnotes'
import { isWatched, useJobs, wantWeek } from './jobs'
import { useNav } from './store'

/*
 * 사서에게 시킨 노트 만들기 알림 — 도서관 어디에 있든 (창을 닫아도 계속 만들고 있음을 보여 줌)
 *   만드는 중: 과목 · 주차 · 단계 / 다 됨: "보기" → 그 과목의 그 주차로
 */

const stageName = (s: string) => STAGES.find((x) => x.key === s)?.name ?? s

export function JobBadge() {
  const jobs = useJobs()
  const { go } = useNav()
  const list = Object.entries(jobs).filter(([key, j]) => !isWatched(key) && (j.busy.length || (j.drafts.length && !j.seen)))
  if (!list.length) return null
  const show = (courseId: string, week: number) => {
    wantWeek(courseId, week)
    go('2F', 'courses', courseId)
  }
  return (
    <div className="lib-jobs" role="status" aria-live="polite">
      {list.map(([key, j]) => (
        <div key={key} className={`lib-job ${j.busy.length ? 'busy' : 'ready'}`}>
          <span className="lib-job-dot" aria-hidden />
          <span className="lib-job-text">
            {j.busy.length ? (
              <>
                사서가 만드는 중 · <b>{j.course}</b> {j.week}주차 <small>({j.busy.map(stageName).join(' · ')})</small>
              </>
            ) : (
              <>
                초안이 준비됐어요 · <b>{j.course}</b> {j.week}주차 <small>({j.drafts.map((d) => stageName(d.stage)).join(' · ')})</small>
              </>
            )}
          </span>
          <button className="lib-job-go" onClick={() => show(j.courseId, j.week)} aria-label={`${j.course} ${j.week}주차 ${j.busy.length ? '열기' : '초안 보기'}`}>
            {j.busy.length ? '열기' : '보기'}
          </button>
        </div>
      ))}
    </div>
  )
}
