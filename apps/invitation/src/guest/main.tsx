import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { missingFields } from '../lib/content'
import { getStore } from '../lib/store'
import { Loaded } from '../ui/Loaded'
import '../ui/base.css'
import './guest.css'
import { Invitation } from './Invitation'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Loaded load={async () => (await getStore()).getContent()} failed="청첩장을 불러오지 못했습니다.">
      {(content) => (content && !missingFields(content).length
        ? <Invitation content={content} />
        : <p className="notice">아직 편지를 쓰고 있습니다. 조금 뒤에 다시 와 주세요.</p>)}
    </Loaded>
  </StrictMode>,
)
