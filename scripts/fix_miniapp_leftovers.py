# -*- coding: utf-8 -*-
"""修复小程序 emoji 迁移后的残留：跨行文本、按钮内文本、被清空的图标三元。"""
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MINI = os.path.join(ROOT, 'miniapp', 'src')

EDITS = {
    'pages/exam/index.tsx': [
        ("<Text className='result__icon'>{perfect ? '' : passed ? '' : ''}</Text>",
         "<Icon name={perfect ? 'trophy' : passed ? 'party' : 'dumbbell'} size={80} className='result__icon' />"),
        ("""<Text className='exam-card__speak' onClick={() => speak(question.word.word)}>
              🔊 听发音
            </Text>""",
         """<View className='exam-card__speak icon-row' onClick={() => speak(question.word.word)}><Icon name="volume" size={30} /><Text>听发音</Text></View>"""),
    ],
    'pages/learn/index.tsx': [
        ("<Text className='example__speak' onClick={() => speak(word.example)}>🔊 朗读例句</Text>",
         "<View className='example__speak icon-row' onClick={() => speak(word.example)}><Icon name=\"volume\" size={28} /><Text>朗读例句</Text></View>"),
    ],
    'pages/listen/index.tsx': [
        ("""<View className={`tab ${tab === 'game' ? 'tab--on' : ''}`} onClick={() => switchTab('game')}>
          🎯 听音闯关
        </View>""",
         """<View className={`tab ${tab === 'game' ? 'tab--on' : ''}`} onClick={() => switchTab('game')}><Icon name="target" size={32} className="icon-inline" /><Text>听音闯关</Text></View>"""),
        ("""<View className={`tab ${tab === 'drill' ? 'tab--on' : ''}`} onClick={() => switchTab('drill')}>
          🎧 磨耳朵 / 跟读
        </View>""",
         """<View className={`tab ${tab === 'drill' ? 'tab--on' : ''}`} onClick={() => switchTab('drill')}><Icon name="headphones" size={32} className="icon-inline" /><Text>磨耳朵 / 跟读</Text></View>"""),
        ("'朗读中' : '⏳ 记忆停留'", "'朗读中' : '记忆停留'"),
        ("<Text className='result__icon'>{correctCount / Math.max(1, questions.length) >= 0.8 ? '' : ''}</Text>",
         "<Icon name={correctCount / Math.max(1, questions.length) >= 0.8 ? 'trophy' : 'dumbbell'} size={80} className='result__icon' />"),
        ("{playing ? '' : ''}", "{playing ? <Icon name=\"pause\" size={44} tone=\"light\" /> : <Icon name=\"play\" size={44} tone=\"light\" />}"),
        ("""<Text className={`setting-pill ${loop ? 'setting-pill--on' : ''}`} onClick={() => setLoop((v) => !v)}>
                🔄 循环播放
              </Text>""",
         """<View className={`setting-pill ${loop ? 'setting-pill--on' : ''} icon-row`} onClick={() => setLoop((v) => !v)}><Icon name="repeat" size={28} /><Text>循环播放</Text></View>"""),
        ("<Text className='setting-pill' onClick={() => speak(word.word)}>🔊 重听</Text>",
         "<View className='setting-pill icon-row' onClick={() => speak(word.word)}><Icon name=\"volume\" size={28} /><Text>重听</Text></View>"),
        ("<View className='rec-mini' onClick={() => playMine()}>▶ 听我的</View>",
         "<View className='rec-mini icon-row' onClick={() => playMine()}><Icon name=\"play\" size={28} /><Text>听我的</Text></View>"),
        ("<View className='rec-mini' onClick={() => speak(word.word)}>🔊 听标准</View>",
         "<View className='rec-mini icon-row' onClick={() => speak(word.word)}><Icon name=\"volume\" size={28} /><Text>听标准</Text></View>"),
        ("🔁 再练一遍", "再练一遍"),
        ("✅ 达标，移出错题本", "<Icon name=\"check\" size={30} tone=\"light\" className=\"icon-inline\" />达标，移出错题本"),
    ],
    'pages/login/index.tsx': [
        ("<Text className='muted' style={{ display: 'block', marginTop: '8rpx' }}>🔒 账号密码采用加盐哈希存储，服务器不保存明文密码</Text>",
         "<View className=\"muted icon-row\" style={{ display: 'block', marginTop: '8rpx' }}><Icon name=\"lock\" size={28} /><Text>账号密码采用加盐哈希存储，服务器不保存明文密码</Text></View>"),
    ],
    'pages/pet/index.tsx': [
        ("🤚 {canInteract ? '互动' : '已互动'}", "<Icon name=\"hand\" size={30} tone=\"light\" className=\"icon-inline\" />{canInteract ? '互动' : '已互动'}"),
    ],
    'pages/quiz/index.tsx': [
        ("<Text className='result__icon'>{rate >= 80 ? '' : rate >= 50 ? '' : ''}</Text>",
         "<Icon name={rate >= 80 ? 'trophy' : rate >= 50 ? 'dumbbell' : 'sprout'} size={80} className='result__icon' />"),
        ("""<Text className='quiz-card__word' onClick={() => speak(paper.word)}>
            🔊 考查单词：{paper.word}
          </Text>""",
         """<View className='quiz-card__word icon-row' onClick={() => speak(paper.word)}><Icon name="volume" size={30} /><Text>考查单词：{paper.word}</Text></View>"""),
    ],
    'pages/typing/index.tsx': [
        ("""<Text className='rule'>⏱️ 开局 45 秒倒计时，过关后剩余时间<b>延续</b>到下一关</Text>""",
         """<View className='rule icon-row'><Icon name="clock" size={30} /><Text>开局 45 秒倒计时，过关后剩余时间<b>延续</b>到下一关</Text></View>"""),
        ("🔄 再来一次", "再来一次"),
    ],
    'pages/wrong/index.tsx': [
        ("""<View className='btn btn-amber' style={{ marginTop: '32rpx' }} onClick={() => Taro.navigateTo({ url: '/pages/listen/index' })}>
          🎧 去磨耳朵（听音 + 跟读）
        </View>""",
         """<View className='btn btn-amber icon-row' style={{ marginTop: '32rpx' }} onClick={() => Taro.navigateTo({ url: '/pages/listen/index' })}><Icon name="headphones" size={32} tone="light" /><Text>去磨耳朵（听音 + 跟读）</Text></View>"""),
    ],
}


def main():
    for rel, reps in EDITS.items():
        p = os.path.join(MINI, rel)
        src = open(p, encoding='utf-8').read()
        for old, new in reps:
            if old not in src:
                print('MISS', rel, old[:50].replace('\n', '\\n'))
            src = src.replace(old, new)
        open(p, 'w', encoding='utf-8').write(src)
    print('done')


if __name__ == '__main__':
    main()
