import { useState } from 'react'
import { SKILLS } from '../skills'

interface Props {
  selectedId: string
  onSelect: (skillId: string) => void
  onClose: () => void
}

export default function SkillDialog({ selectedId, onSelect, onClose }: Props) {
  const [expandedId, setExpandedId] = useState<string | null>(null)

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="生成Skill模板">
      <div className="modal modal-wide">
        <div className="modal-head">
          <h2 className="modal-title">生成Skill模板</h2>
          <button type="button" className="btn-icon" aria-label="关闭生成Skill模板" onClick={onClose}>
            ×
          </button>
        </div>
        <p className="modal-sub">选择生成打招呼语时使用的技能。</p>
        <ul className="skill-list">
          {SKILLS.map((skill) => {
            const expanded = expandedId === skill.id
            const selected = skill.id === selectedId
            return (
              <li key={skill.id} className={selected ? 'skill-card skill-card-active' : 'skill-card'}>
                <div className="skill-head">
                  <span className="skill-name">{skill.name}</span>
                  {selected ? (
                    <span className="skill-chip skill-chip-active">使用中</span>
                  ) : (
                    skill.builtin && <span className="skill-chip">内置 · 不可修改</span>
                  )}
                </div>
                <p className="skill-desc">{skill.description}</p>
                <div className="skill-actions">
                  <button
                    type="button"
                    className="skill-toggle"
                    onClick={() => setExpandedId(expanded ? null : skill.id)}
                  >
                    {expanded ? '收起技能内容' : '查看技能内容'}
                  </button>
                  {!selected && (
                    <button type="button" className="skill-toggle" onClick={() => onSelect(skill.id)}>
                      选用此技能
                    </button>
                  )}
                </div>
                {expanded && <pre className="skill-content">{skill.instructions}</pre>}
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}