package prompt

import (
	"strings"
	"testing"

	"github.com/aimerneige/muse-oracle-engine/internal/domain"
)

func TestRenderStorybookIncludesDialogueLanguage(t *testing.T) {
	t.Parallel()

	engine, err := NewEngine()
	if err != nil {
		t.Fatalf("failed to create prompt engine: %v", err)
	}

	got, err := engine.RenderStorybook(StorybookData{
		Language: "English",
	})
	if err != nil {
		t.Fatalf("RenderStorybook returned error: %v", err)
	}

	if !strings.Contains(got, "## 对白气泡语言：") {
		t.Fatal("expected storybook prompt to contain dialogue language section")
	}
	if !strings.Contains(got, "只有对白气泡中的台词内容使用 English") {
		t.Fatal("expected storybook prompt to scope language to speech bubble dialogue")
	}
	if !strings.Contains(got, "漫符与特效声必须固定使用日语片假名 SFX") {
		t.Fatal("expected storybook prompt to keep manga symbols as Japanese katakana SFX")
	}
}

func TestRenderStorybookDefaultsDialogueLanguageToChinese(t *testing.T) {
	t.Parallel()

	engine, err := NewEngine()
	if err != nil {
		t.Fatalf("failed to create prompt engine: %v", err)
	}

	got, err := engine.RenderStorybook(StorybookData{})
	if err != nil {
		t.Fatalf("RenderStorybook returned error: %v", err)
	}

	if !strings.Contains(got, "只有对白气泡中的台词内容使用 中文") {
		t.Fatal("expected empty language to default to Chinese")
	}
}

func TestRenderComicDrawIncludesDialogueLanguage(t *testing.T) {
	t.Parallel()

	engine, err := NewEngine()
	if err != nil {
		t.Fatalf("failed to create prompt engine: %v", err)
	}

	got, err := engine.RenderComicDraw("watercolor", ComicDrawData{
		Language: "English",
	})
	if err != nil {
		t.Fatalf("RenderComicDraw returned error: %v", err)
	}

	if !strings.Contains(got, "气泡内文字必须使用 English") {
		t.Fatal("expected comic draw prompt to use configured dialogue language")
	}
	if !strings.Contains(got, "拟声词 (SFX) 保持为日语片假名") {
		t.Fatal("expected comic draw prompt to keep SFX as Japanese katakana")
	}
}

func TestRenderComicDrawPageNumberLine(t *testing.T) {
	t.Parallel()

	engine, err := NewEngine()
	if err != nil {
		t.Fatalf("failed to create prompt engine: %v", err)
	}

	withoutPageNumber, err := engine.RenderComicDraw("watercolor", ComicDrawData{
		PanelContent: "panel content",
	})
	if err != nil {
		t.Fatalf("RenderComicDraw without page number returned error: %v", err)
	}
	if strings.Contains(withoutPageNumber, "页码标记") {
		t.Fatal("expected comic draw prompt to omit page number instruction when disabled")
	}

	withPageNumber, err := engine.RenderComicDraw("watercolor", ComicDrawData{
		PanelContent: "panel content",
		PageNumber:   3,
	})
	if err != nil {
		t.Fatalf("RenderComicDraw with page number returned error: %v", err)
	}
	wantLine := PageNumberPromptLine(3)
	if !strings.HasSuffix(withPageNumber, "\n\n"+wantLine) {
		t.Fatalf("expected prompt to end with page number line %q, got suffix %q", wantLine, withPageNumber[max(0, len(withPageNumber)-120):])
	}
}

func TestRenderLongMangaPromptsUseSeparateJSONFlow(t *testing.T) {
	t.Parallel()

	engine, err := NewEngine()
	if err != nil {
		t.Fatalf("failed to create prompt engine: %v", err)
	}

	character := domain.Character{
		ID:          "honoka",
		Name:        "高坂穗乃果",
		NameEN:      "Kousaka Honoka",
		Series:      "lovelive",
		Personality: "开朗元气",
	}

	outline, err := engine.RenderLongMangaOutline(LongMangaOutlineData{
		Characters:  []domain.Character{character},
		PlotHint:    "长篇连续剧情",
		StoryLength: 12,
		TotalPanels: 48,
	})
	if err != nil {
		t.Fatalf("RenderLongMangaOutline returned error: %v", err)
	}
	if !strings.Contains(outline, "自动化长篇漫画剧情梗概引擎") {
		t.Fatal("expected long manga outline prompt role")
	}
	if !strings.Contains(outline, "`lovelive/honoka`") {
		t.Fatal("expected long manga outline prompt to expose stable character ID")
	}
	if !strings.Contains(outline, "只输出 JSON 对象") || strings.Contains(outline, "```json") {
		t.Fatal("expected long manga outline prompt to require raw JSON output")
	}
	if !strings.Contains(outline, "严格生成 12 话") || !strings.Contains(outline, "共 48 格") || !strings.Contains(outline, `"total_episodes": 12`) {
		t.Fatal("expected long manga outline prompt to include the requested story length")
	}

	freeLengthOutline, err := engine.RenderLongMangaOutline(LongMangaOutlineData{
		Characters: []domain.Character{character},
		PlotHint:   "长篇连续剧情",
	})
	if err != nil {
		t.Fatalf("RenderLongMangaOutline returned error: %v", err)
	}
	if strings.Contains(freeLengthOutline, "严格生成") || strings.Contains(freeLengthOutline, "剧情长度硬规则") {
		t.Fatal("expected long manga outline prompt to omit fixed story length when unset")
	}

	episode, err := engine.RenderLongMangaEpisode(LongMangaEpisodeData{
		Characters: []domain.Character{character},
		CharacterCostumes: []domain.LongMangaCostumeState{
			{CharacterID: "lovelive/honoka", Outfit: "深蓝校服外套、白衬衫、红色领结、格子裙、书包", UpdateReason: "延续上一话"},
		},
		FullOutline: domain.LongMangaOutline{
			TotalEpisodes: 1,
			Episodes: []domain.LongMangaEpisodeOutline{
				{Episode: 1, Title: "晨间约定", Summary: "确认计划", CharacterIDs: []string{"lovelive/honoka"}},
			},
		},
		Episode: domain.LongMangaEpisodeOutline{
			Episode:      1,
			Title:        "晨间约定",
			Summary:      "确认计划",
			CharacterIDs: []string{"lovelive/honoka"},
		},
	})
	if err != nil {
		t.Fatalf("RenderLongMangaEpisode returned error: %v", err)
	}
	if !strings.Contains(episode, "自动化长篇漫画单话分镜脚本引擎") {
		t.Fatal("expected long manga episode prompt role")
	}
	if !strings.Contains(episode, "每一格返回实际出现或明确需要引用的角色 ID") {
		t.Fatal("expected long manga episode prompt to require per-panel character IDs")
	}
	if !strings.Contains(episode, "角色服饰连续性状态") {
		t.Fatal("expected long manga episode prompt to include costume continuity section")
	}
	if !strings.Contains(episode, "深蓝校服外套、白衬衫、红色领结、格子裙、书包") {
		t.Fatal("expected long manga episode prompt to include current costume state")
	}
	if !strings.Contains(episode, `"costume_states"`) {
		t.Fatal("expected long manga episode prompt to require costume state output")
	}

	batch, err := engine.RenderLongMangaBatchStoryboard(LongMangaBatchStoryboardData{
		Characters: []domain.Character{character},
		FullOutline: domain.LongMangaOutline{
			TotalEpisodes: 1,
			Episodes: []domain.LongMangaEpisodeOutline{
				{Episode: 1, Title: "晨间约定", Summary: "确认计划", CharacterIDs: []string{"lovelive/honoka"}},
			},
		},
	})
	if err != nil {
		t.Fatalf("RenderLongMangaBatchStoryboard returned error: %v", err)
	}
	if !strings.Contains(batch, "自动化长篇漫画批量分镜脚本引擎") {
		t.Fatal("expected long manga batch storyboard prompt role")
	}
	if !strings.Contains(batch, `"episodes"`) || !strings.Contains(batch, `"costume_states"`) {
		t.Fatal("expected batch storyboard prompt to require episodes and costume states")
	}
}

func TestRenderFourPanelPrompts(t *testing.T) {
	t.Parallel()

	engine, err := NewEngine()
	if err != nil {
		t.Fatalf("failed to create engine: %v", err)
	}
	characters := []domain.Character{{
		ID: "honoka", Name: "高坂穗乃果", NameEN: "Kousaka Honoka", Series: "lovelive", Personality: "开朗元气",
	}}

	outlinePrompt, err := engine.RenderFourPanelOutline(FourPanelOutlineData{
		Characters: characters,
		PlotHint:   "放学后的点心",
		Language:   "中文",
	})
	if err != nil {
		t.Fatalf("failed to render four-panel outline prompt: %v", err)
	}
	if !strings.Contains(outlinePrompt, "候选彼此独立") || !strings.Contains(outlinePrompt, "起、承、转、合") {
		t.Fatalf("expected independent four-part story constraints, got %s", outlinePrompt)
	}

	storyboardPrompt, err := engine.RenderFourPanelStoryboard(FourPanelStoryboardData{
		Characters: characters,
		Episode: domain.LongMangaEpisodeOutline{
			Episode: 1, Title: "点心危机", Summary: "起承转合", CharacterIDs: []string{"lovelive/honoka"},
		},
		Language: "中文",
	})
	if err != nil {
		t.Fatalf("failed to render four-panel storyboard prompt: %v", err)
	}
	if !strings.Contains(storyboardPrompt, "严格包含 4 项") || !strings.Contains(storyboardPrompt, "禁止分镜子标题") {
		t.Fatalf("expected strict title-free four-panel constraints, got %s", storyboardPrompt)
	}
	if strings.Contains(storyboardPrompt, `"content": "#####`) || strings.Contains(storyboardPrompt, "第4格【合】") {
		t.Fatalf("expected four-panel content examples without subtitles, got %s", storyboardPrompt)
	}
}
