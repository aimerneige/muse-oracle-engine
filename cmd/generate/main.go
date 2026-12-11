package main

import (
	"bufio"
	"context"
	"flag"
	"fmt"
	"log"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/aimerneige/muse-oracle-engine/internal/chardb"
	"github.com/aimerneige/muse-oracle-engine/internal/config"
	"github.com/aimerneige/muse-oracle-engine/internal/domain"
	"github.com/aimerneige/muse-oracle-engine/internal/pipeline"
	"github.com/aimerneige/muse-oracle-engine/internal/prompt"
	"github.com/aimerneige/muse-oracle-engine/internal/provider/image"
	"github.com/aimerneige/muse-oracle-engine/internal/provider/llm"
	"github.com/aimerneige/muse-oracle-engine/internal/service"
	"github.com/aimerneige/muse-oracle-engine/internal/storage"
	"github.com/google/uuid"
	"github.com/joho/godotenv"
)

func main() {
	// Define flags
	characters := flag.String("characters", "", "Comma-separated character IDs, e.g. 'lovelive/honoka,lovelive/umi'")
	plotHint := flag.String("plot", "", "Story direction / plot hint")
	style := flag.String("style", "", "Required comic style: anime_3d_engine, chibi_figure, figma_figure, watercolor, crayon_doodle, papercraft_cutout, pixel_art, plush_photography, retro_pop_comic")
	language := flag.String("language", domain.DefaultLanguage, "Speech bubble dialogue language")
	pageNumber := flag.Bool("page-number", false, "Append a prompt line instructing the AI to draw a page number in the bottom-right corner")
	resumeID := flag.String("resume", "", "Resume an existing project by ID")
	retryImage := flag.Int("retry-image", 0, "Retry generating a specific image by 1-based index (requires --resume)")
	listChars := flag.Bool("list-characters", false, "List all available characters")
	listStyles := flag.Bool("list-styles", false, "List all available comic styles")
	listModels := flag.Bool("list-models", false, "List all available models")
	promptOnly := flag.Bool("prompt-only", false, "Output prompts instead of calling image generation API")
	longManga := flag.Bool("long-manga", false, "Use long manga flow: outline, human confirmation, then one batch request for all episode storyboards")
	longMangaBatchStoryboard := flag.Bool("long-manga-batch-storyboard", false, "Deprecated: long manga storyboards are generated in batch by default")
	longMangaEpisodeByEpisode := flag.Bool("long-manga-episode-by-episode", false, "Use the legacy episode-by-episode long manga storyboard flow (requires --long-manga)")
	storyLength := flag.Int("story-length", 0, "Optional long manga story length in episodes (minimum 2; omit to let the LLM decide)")
	fourPanelManga := flag.Bool("four-panel-manga", false, "Generate four-panel story candidates, select by number, then build strict four-panel storyboards")
	flag.Parse()
	storyLengthSet := false
	pageNumberSet := false
	flag.Visit(func(current *flag.Flag) {
		switch current.Name {
		case "story-length":
			storyLengthSet = true
		case "page-number":
			pageNumberSet = true
		}
	})
	if *longManga && *fourPanelManga {
		log.Fatal("--long-manga and --four-panel-manga cannot be used together")
	}
	if *longMangaEpisodeByEpisode && !*longManga {
		log.Fatal("--long-manga-episode-by-episode requires --long-manga")
	}
	if *longMangaEpisodeByEpisode && *fourPanelManga {
		log.Fatal("--long-manga-episode-by-episode cannot be used with --four-panel-manga")
	}
	if *longMangaBatchStoryboard && !*longManga {
		log.Fatal("--long-manga-batch-storyboard requires --long-manga")
	}
	if *longMangaBatchStoryboard && *longMangaEpisodeByEpisode {
		log.Fatal("--long-manga-batch-storyboard and --long-manga-episode-by-episode cannot be used together")
	}
	if storyLengthSet && *storyLength < domain.MinLongMangaStoryLength {
		log.Fatalf("--story-length must be at least %d", domain.MinLongMangaStoryLength)
	}

	// Load .env file
	if err := godotenv.Load(); err != nil {
		log.Println("Warning: .env file not found, using environment variables")
	}

	cfg := config.LoadFromEnv()

	// Initialize character database
	charRegistry, err := chardb.NewEmbeddedRegistry()
	if err != nil {
		log.Fatalf("Failed to load character database: %v", err)
	}
	// Load user-defined characters from external directory (if configured)
	if cfg.CharDBDir != "" {
		if err := charRegistry.LoadExternalDir(cfg.CharDBDir); err != nil {
			log.Printf("Warning: failed to load external characters: %v", err)
		}
	}

	// Initialize prompt engine early so custom styles are loaded for --list-styles
	promptEngine, err := prompt.NewEngine()
	if err != nil {
		log.Fatalf("Failed to initialize prompt engine: %v", err)
	}
	if cfg.StylesDir != "" {
		if err := promptEngine.LoadExternalDir(cfg.StylesDir); err != nil {
			log.Printf("Warning: failed to load external styles: %v", err)
		}
	}

	// Handle list commands
	if *listChars {
		printCharacters(charRegistry)
		return
	}
	if *listStyles {
		printStyles()
		return
	}
	if *listModels {
		printModels()
		return
	}

	// Override image provider to prompt-only if flag is set
	if *promptOnly {
		cfg.ImageProvider = "prompt"
	}

	// Validate config
	if err := cfg.Validate(); err != nil {
		log.Fatalf("Configuration error: %v", err)
	}

	// Initialize LLM provider
	llmProvider, err := createLLMProvider(cfg)
	if err != nil {
		log.Fatalf("Failed to create LLM provider: %v", err)
	}
	log.Printf("✓ LLM provider: %s", llmProvider.Name())

	// Initialize image provider
	imgProvider, err := createImageProvider(cfg)
	if err != nil {
		log.Fatalf("Failed to create image provider: %v", err)
	}
	log.Printf("✓ Image provider: %s", imgProvider.Name())

	// Initialize storage
	store, err := storage.NewFileStore(cfg.DataDir)
	if err != nil {
		log.Fatalf("Failed to initialize storage: %v", err)
	}
	longMangaStore, err := storage.NewLongMangaStore(cfg.DataDir)
	if err != nil {
		log.Fatalf("Failed to initialize long manga storage: %v", err)
	}
	fourPanelMangaStore, err := storage.NewFourPanelMangaStore(cfg.DataDir)
	if err != nil {
		log.Fatalf("Failed to initialize four-panel manga storage: %v", err)
	}

	// Initialize services
	storySvc := service.NewStoryService(llmProvider, promptEngine)
	longMangaSvc := service.NewLongMangaService(llmProvider, promptEngine)
	comicSvc := service.NewComicService(imgProvider, promptEngine, store)

	// Build pipeline steps
	steps := []pipeline.Step{
		pipeline.NewStoryboardStep(storySvc),
		pipeline.NewCLIReviewStep(),
		pipeline.NewImageStep(comicSvc),
	}

	p := pipeline.NewPipeline(store, steps...)

	ctx := context.Background()

	// Create or resume project
	var project *domain.Project
	if *resumeID != "" {
		project, err = store.Load(*resumeID)
		if err != nil {
			log.Fatalf("Failed to load project %s: %v", *resumeID, err)
		}
		log.Printf("✓ Resumed project: %s (status: %s)", project.ID, project.Status)
		if storyLengthSet {
			project.StoryLength = *storyLength
		}
		if pageNumberSet {
			project.PageNumber = *pageNumber
		}
	} else {
		// Validate required inputs
		if *characters == "" || *plotHint == "" || *style == "" {
			fmt.Println("Usage: generate --characters <ids> --plot <hint> --style <style>")
			fmt.Println()
			fmt.Println("Example:")
			fmt.Println("  generate --characters 'lovelive/honoka,lovelive/umi' \\")
			fmt.Println("           --plot '二人在学校里的温馨日常，发糖向，轻百合向' \\")
			fmt.Println("           --style chibi_figure \\")
			fmt.Println("           --language 中文")
			fmt.Println()
			fmt.Println("Run with --list-characters or --list-styles to see available options.")
			os.Exit(1)
		}

		project, err = createProject(charRegistry, *characters, *plotHint, *style, *language, *storyLength, *pageNumber)
		if err != nil {
			log.Fatalf("Failed to create project: %v", err)
		}
		log.Printf("✓ Created project: %s", project.ID)
	}

	// Handle single image retry
	if *retryImage > 0 {
		if *resumeID == "" {
			log.Fatalf("--retry-image requires --resume to specify the project")
		}
		if project.Storyboard == nil || len(project.Images) == 0 {
			log.Fatalf("Project has no images to retry — generate images first")
		}
		if *retryImage > len(project.Images) {
			log.Fatalf("Image index %d out of range [1, %d]", *retryImage, len(project.Images))
		}

		imgIdx := *retryImage
		attempt := project.Images[imgIdx-1].Attempt + 1
		log.Printf("=== 重试生成第 %d 张图片 (attempt %d) ===", imgIdx, attempt)

		project.ResetSingleImage(imgIdx)

		if err := comicSvc.GenerateSingleImage(ctx, project, imgIdx); err != nil {
			_ = store.Save(project)
			log.Fatalf("Failed to generate image %d: %v", imgIdx, err)
		}

		if err := store.Save(project); err != nil {
			log.Fatalf("Failed to save project: %v", err)
		}

		img := project.Images[imgIdx-1]
		log.Printf("✓ 第 %d 张图片已重新生成: %s", imgIdx, img.FilePath)
		return
	}

	if *longManga {
		if err := runLongMangaFlow(ctx, project, store, longMangaStore, longMangaSvc, *longMangaEpisodeByEpisode); err != nil {
			log.Printf("Long manga flow error: %v", err)
			resumeCommand := fmt.Sprintf("generate --resume %s --long-manga", project.ID)
			if *longMangaEpisodeByEpisode {
				resumeCommand += " --long-manga-episode-by-episode"
			}
			log.Printf("Project saved. Resume with: %s", resumeCommand)
			os.Exit(1)
		}
		log.Println("=== Long manga storyboards completed ===")
		log.Println("=== Continuing to image generation ===")
		if err := p.Run(ctx, project); err != nil {
			log.Printf("Pipeline error: %v", err)
			log.Printf("Project saved. Resume with: generate --resume %s", project.ID)
			os.Exit(1)
		}
		log.Println("=== 全部任务完成 ===")
		log.Printf("输出目录: %s", store.ProjectDir(project.ID))
		return
	}

	if *fourPanelManga {
		if err := runFourPanelMangaFlow(ctx, project, store, fourPanelMangaStore, longMangaSvc); err != nil {
			log.Printf("Four-panel manga flow error: %v", err)
			log.Printf("Project saved. Resume with: generate --resume %s --four-panel-manga", project.ID)
			os.Exit(1)
		}
		log.Println("=== Four-panel manga storyboards completed ===")
		log.Println("=== Continuing to image generation ===")
		if err := p.Run(ctx, project); err != nil {
			log.Printf("Pipeline error: %v", err)
			log.Printf("Project saved. Resume with: generate --resume %s", project.ID)
			os.Exit(1)
		}
		log.Println("=== 全部任务完成 ===")
		log.Printf("输出目录: %s", store.ProjectDir(project.ID))
		return
	}

	// Run pipeline
	log.Println("=== 开始生成漫画 ===")
	if err := p.Run(ctx, project); err != nil {
		log.Printf("Pipeline error: %v", err)
		log.Printf("Project saved. Resume with: generate --resume %s", project.ID)
		os.Exit(1)
	}

	log.Println("=== 全部任务完成 ===")
	log.Printf("输出目录: %s", store.ProjectDir(project.ID))
}

func createProject(reg *chardb.Registry, characterIDs, plotHint, styleName, language string, storyLength int, pageNumber bool) (*domain.Project, error) {
	// Parse character IDs
	ids := strings.Split(characterIDs, ",")
	var chars []domain.Character
	for _, id := range ids {
		id = strings.TrimSpace(id)
		c, ok := reg.GetCharacter(id)
		if !ok {
			return nil, fmt.Errorf("character not found: %s", id)
		}
		chars = append(chars, c)
	}

	// Validate style
	comicStyle := domain.ComicStyle(styleName)
	if !comicStyle.IsValid() {
		return nil, fmt.Errorf("unknown comic style: %s", styleName)
	}

	return &domain.Project{
		ID:          uuid.New().String(),
		Status:      domain.StatusCreated,
		Characters:  chars,
		PlotHint:    plotHint,
		StoryLength: storyLength,
		Style:       comicStyle,
		Language:    domain.NormalizeLanguage(language),
		PageNumber:  pageNumber,
		CreatedAt:   time.Now(),
		UpdatedAt:   time.Now(),
	}, nil
}

func runLongMangaFlow(ctx context.Context, project *domain.Project, store storage.Store, longStore *storage.LongMangaStore, svc *service.LongMangaService, episodeByEpisode bool) error {
	if err := store.Save(project); err != nil {
		return fmt.Errorf("failed to save project: %w", err)
	}

	state, err := longStore.Load(project.ID)
	if err != nil {
		if !strings.Contains(err.Error(), "not found") {
			return err
		}
		log.Println("=== Generating long manga outline ===")
		state, err = svc.GenerateOutlineWithStore(ctx, project, longStore)
		if err != nil {
			return err
		}
		if err := longStore.Save(state); err != nil {
			return err
		}
		if _, err := longStore.SaveOutline(project.ID, state.Outline); err != nil {
			return err
		}
	}

	printLongMangaOutline(state)
	if state.ConfirmedOutline == nil {
		if err := confirmLongMangaOutline(project.ID, longStore, svc); err != nil {
			return err
		}
		state, err = longStore.Load(project.ID)
		if err != nil {
			return err
		}
	}

	if episodeByEpisode {
		log.Println("=== Generating all confirmed long manga episode storyboards ===")
		err = svc.GenerateAllEpisodes(ctx, project, state, longStore)
	} else {
		log.Println("=== Generating all confirmed long manga episode storyboards in batch ===")
		err = svc.GenerateAllEpisodesBatch(ctx, project, state, longStore)
	}
	if err != nil {
		_ = longStore.Save(state)
		return err
	}
	if err := service.ApplyLongMangaStateToProject(project, state); err != nil {
		return err
	}
	if err := longStore.Save(state); err != nil {
		return err
	}
	if err := store.Save(project); err != nil {
		return err
	}
	return nil
}

func confirmLongMangaOutline(projectID string, longStore *storage.LongMangaStore, svc *service.LongMangaService) error {
	fmt.Printf("\nOutline state saved to: %s\n", longStore.StatePath(projectID))
	fmt.Printf("Outline result saved to: %s\n", longStore.OutlinePath(projectID))
	fmt.Print("Review or edit the outline JSON, then type y to confirm and generate all episode storyboards: ")

	answer, err := bufio.NewReader(os.Stdin).ReadString('\n')
	if err != nil {
		return fmt.Errorf("failed to read confirmation: %w", err)
	}
	if strings.ToLower(strings.TrimSpace(answer)) != "y" {
		return fmt.Errorf("outline confirmation was not accepted")
	}

	state, err := longStore.Load(projectID)
	if err != nil {
		return err
	}
	if state.Outline == nil {
		return fmt.Errorf("outline is required before confirmation")
	}
	if err := svc.ConfirmOutline(state, *state.Outline); err != nil {
		return err
	}
	return longStore.Save(state)
}

func runFourPanelMangaFlow(ctx context.Context, project *domain.Project, store storage.Store, fourPanelStore *storage.LongMangaStore, svc *service.LongMangaService) error {
	if err := store.Save(project); err != nil {
		return fmt.Errorf("failed to save project: %w", err)
	}

	state, err := fourPanelStore.Load(project.ID)
	if err != nil {
		if !strings.Contains(err.Error(), "not found") {
			return err
		}
		log.Println("=== Generating four-panel manga story candidates ===")
		state, err = svc.GenerateFourPanelOutlineWithStore(ctx, project, fourPanelStore)
		if err != nil {
			return err
		}
		if err := fourPanelStore.Save(state); err != nil {
			return err
		}
		if _, err := fourPanelStore.SaveOutline(project.ID, state.Outline); err != nil {
			return err
		}
	}

	printFourPanelMangaOutline(state)
	if state.ConfirmedOutline == nil {
		if err := selectFourPanelMangaStories(project.ID, fourPanelStore, svc); err != nil {
			return err
		}
		state, err = fourPanelStore.Load(project.ID)
		if err != nil {
			return err
		}
	}

	log.Println("=== Generating selected four-panel manga storyboards ===")
	if err := svc.GenerateAllFourPanelStories(ctx, project, state, fourPanelStore); err != nil {
		_ = fourPanelStore.Save(state)
		return err
	}
	if err := service.ApplyFourPanelMangaStateToProject(project, state); err != nil {
		return err
	}
	if err := fourPanelStore.Save(state); err != nil {
		return err
	}
	return store.Save(project)
}

func selectFourPanelMangaStories(projectID string, fourPanelStore *storage.LongMangaStore, svc *service.LongMangaService) error {
	fmt.Printf("\nOutline state saved to: %s\n", fourPanelStore.StatePath(projectID))
	fmt.Printf("Outline result saved to: %s\n", fourPanelStore.OutlinePath(projectID))
	fmt.Print("Select story numbers to generate, separated by commas (for example 1,3,4): ")

	answer, err := bufio.NewReader(os.Stdin).ReadString('\n')
	if err != nil {
		return fmt.Errorf("failed to read four-panel story selection: %w", err)
	}
	storyNumbers, err := parseStorySelection(answer)
	if err != nil {
		return err
	}

	state, err := fourPanelStore.Load(projectID)
	if err != nil {
		return err
	}
	if state.Outline == nil {
		return fmt.Errorf("four-panel outline is required before selection")
	}
	selected, err := service.SelectFourPanelStories(*state.Outline, storyNumbers)
	if err != nil {
		return err
	}
	if err := svc.ConfirmOutline(state, selected); err != nil {
		return err
	}
	return fourPanelStore.Save(state)
}

func parseStorySelection(input string) ([]int, error) {
	parts := strings.Split(strings.TrimSpace(input), ",")
	storyNumbers := make([]int, 0, len(parts))
	for _, part := range parts {
		part = strings.TrimSpace(part)
		if part == "" {
			return nil, fmt.Errorf("story selection must use comma-separated positive numbers")
		}
		storyNumber, err := strconv.Atoi(part)
		if err != nil || storyNumber < 1 {
			return nil, fmt.Errorf("invalid story number %q", part)
		}
		storyNumbers = append(storyNumbers, storyNumber)
	}
	return storyNumbers, nil
}

func printFourPanelMangaOutline(state *domain.LongMangaState) {
	if state.Outline == nil {
		return
	}

	fmt.Printf("\n=== Four-Panel Manga Candidates (%d stories) ===\n", state.Outline.TotalEpisodes)
	for _, story := range state.Outline.Episodes {
		fmt.Printf("%d. 《%s》: %s\n", story.Episode, story.Title, story.Summary)
		if len(story.CharacterIDs) > 0 {
			fmt.Printf("  Characters: %s\n", strings.Join(story.CharacterIDs, ", "))
		}
	}
}

func printLongMangaOutline(state *domain.LongMangaState) {
	if state.Outline == nil {
		return
	}

	fmt.Printf("\n=== Long Manga Outline (%d episodes) ===\n", state.Outline.TotalEpisodes)
	for _, episode := range state.Outline.Episodes {
		fmt.Printf("第 %d 话《%s》: %s\n", episode.Episode, episode.Title, episode.Summary)
		if len(episode.CharacterIDs) > 0 {
			fmt.Printf("  Characters: %s\n", strings.Join(episode.CharacterIDs, ", "))
		}
	}
}

func createLLMProvider(cfg *config.Config) (llm.Provider, error) {
	switch cfg.LLMProvider {
	case "mock":
		return llm.NewMockProvider(), nil
	case "gemini":
		model := llm.Gemini3Pro // default
		// Map common model strings to enum
		switch cfg.LLMModel {
		case "gemini-3.1-pro-preview":
			model = llm.Gemini3Pro
		case "gemini-3.6-flash":
			model = llm.Gemini3Flash
		case "gemini-3.5-flash-lite":
			model = llm.Gemini3FlashLite
		case "gemini-2.5-pro":
			model = llm.Gemini2Pro
		case "gemini-2.5-flash":
			model = llm.Gemini2Flash
		case "gemini-2.5-flash-lite":
			model = llm.Gemini2FlashLite
		}
		return llm.NewGeminiAdapter(cfg.GeminiAPIKey, model)
	case "gemini-bridge":
		timeout := time.Duration(cfg.GeminiBridgeTimeoutSeconds) * time.Second
		return llm.NewGeminiBridgeAdapter(cfg.GeminiBridgeEndpoint, cfg.GeminiBridgeModel, timeout), nil
	case "deepseek":
		model := llm.DeepSeekChat
		switch cfg.LLMModel {
		case "deepseek-v4-flash":
			model = llm.DeepSeekV4Flash
		case "deepseek-v4-pro":
			model = llm.DeepSeekV4Pro
		}
		return llm.NewDeepSeekAdapter(cfg.DeepSeekAPIKey, model), nil
	case "openai":
		model := cfg.LLMModel
		if model == "" {
			model = "gpt-5.5"
		}
		return llm.NewOpenAICompatAdapter("openai", cfg.OpenAIBaseURL, cfg.OpenAIAPIKey, model), nil

	default:
		return nil, fmt.Errorf("unknown LLM provider: %s", cfg.LLMProvider)
	}
}

func createImageProvider(cfg *config.Config) (image.Provider, error) {
	switch cfg.ImageProvider {
	case "mock":
		return image.NewMockProvider(), nil
	case "prompt":
		return image.NewDryRunProvider(), nil
	case "gemini":
		model := image.GeminiImage31Flash // default
		switch cfg.ImageModel {
		case "gemini-3.1-flash-image-preview":
			model = image.GeminiImage31Flash
		case "gemini-3.1-flash-lite-image":
			model = image.GeminiImage31FlashLite
		case "gemini-3-pro-image-preview":
			model = image.GeminiImage3Pro
		case "gemini-2.5-flash-image":
			model = image.GeminiImage25Flash
		}
		imageSize := cfg.GeminiImageSize
		if model == image.GeminiImage31FlashLite && imageSize != "1K" {
			log.Printf("Warning: nano-banana-2-lite (gemini-3.1-flash-lite-image) only supports 1K resolution, forcing 1K (ignoring configured %s)", imageSize)
			imageSize = "1K"
		}
		return image.NewGeminiImageAdapter(cfg.GeminiAPIKey, model, imageSize)
	case "gemini-bridge":
		timeout := time.Duration(cfg.GeminiBridgeTimeoutSeconds) * time.Second
		return image.NewGeminiBridgeAdapter(cfg.GeminiBridgeEndpoint, cfg.GeminiBridgeModel, timeout), nil
	case "openai":
		model := image.DALLE3
		switch cfg.ImageModel {
		case "dall-e-2":
			model = image.DALLE2
		case "dall-e-3":
			model = image.DALLE3
		}
		return image.NewOpenAIImageAdapter(cfg.OpenAIAPIKey, model), nil
	case "gpt-image":
		return image.NewGPTImageAdapter(cfg), nil

	default:
		return nil, fmt.Errorf("unknown image provider: %s", cfg.ImageProvider)
	}
}

func printCharacters(reg *chardb.Registry) {
	for _, series := range reg.ListSeries() {
		fmt.Printf("\n📺 %s (%s)\n", series.Name, series.ID)
		chars := reg.ListCharacters(series.ID)
		for _, c := range chars {
			fmt.Printf("   ├─ %s/%s — %s (%s)\n", c.Series, c.ID, c.Name, c.NameEN)
		}
	}
}

func printStyles() {
	fmt.Println("\n🎨 可用画风:")
	for _, meta := range domain.StyleRegistry {
		fmt.Printf("   ├─ %-15s — %s\n", meta.ID, meta.Description)
	}
}

func printModels() {
	fmt.Println("\n🤖 LLM 模型:")
	fmt.Println("  Provider: gemini")
	fmt.Println("   ├─ gemini-3.1-pro-preview      (Gemini 3.1 Pro)")
	fmt.Println("   ├─ gemini-3.6-flash             (Gemini 3.6 Flash)")
	fmt.Println("   ├─ gemini-3.5-flash-lite        (Gemini 3.5 Flash Lite)")
	fmt.Println("   ├─ gemini-2.5-pro               (Gemini 2.5 Pro)")
	fmt.Println("   ├─ gemini-2.5-flash             (Gemini 2.5 Flash)")
	fmt.Println("   └─ gemini-2.5-flash-lite        (Gemini 2.5 Flash Lite)")
	fmt.Println("  Provider: deepseek")
	fmt.Println("   ├─ deepseek-chat                (DeepSeek Chat)")
	fmt.Println("   ├─ deepseek-v4-flash            (DeepSeek V4 Flash)")
	fmt.Println("   └─ deepseek-v4-pro              (DeepSeek V4 Pro)")
	fmt.Println("  Provider: openai")
	fmt.Println("   └─ gpt-5.5                      (OpenAI-compatible chat, default)")
	fmt.Println("      OPENAI_BASE_URL can point to a compatible proxy such as 302.ai")
	fmt.Println("  Provider: gemini-bridge")
	fmt.Println("   └─ fast / thinking / pro (configured by GEMINI_BRIDGE_MODEL, default: pro)")

	fmt.Println("\n🖼️  图像生成模型:")
	fmt.Println("  Provider: gemini")
	fmt.Println("   ├─ gemini-3.1-flash-image-preview (Gemini 3.1 Flash Image)")
	fmt.Println("   ├─ gemini-3.1-flash-lite-image   (Gemini 3.1 Flash Lite Image, 仅支持 1K)")
	fmt.Println("   ├─ gemini-3-pro-image-preview     (Gemini 3 Pro Image)")
	fmt.Println("   └─ gemini-2.5-flash-image         (Gemini 2.5 Flash Image)")
	fmt.Println("   分辨率可通过 GEMINI_IMAGE_SIZE 配置: 1K / 2K / 4K (默认: 1K)")
	fmt.Println("  Provider: gemini-bridge")
	fmt.Println("   └─ fast / thinking / pro (configured by GEMINI_BRIDGE_MODEL, default: pro)")
	fmt.Println("  Provider: openai")
	fmt.Println("   ├─ dall-e-3 (DALL·E 3, 默认)")
	fmt.Println("   └─ dall-e-2 (DALL·E 2)")
	fmt.Println("  Provider: gpt-image")
	fmt.Println("   ├─ gpt-image-2-plus (默认)")
	fmt.Println("   ├─ gpt-image-2")
	fmt.Println("   ├─ gpt-image-1")
	fmt.Println("   ├─ gpt-image-1-mini")
	fmt.Println("   └─ gpt-image-1.5")
	fmt.Println("   环境变量 GPT_IMAGE_ENDPOINT 可自定义 API 地址 (默认: 302.ai proxy)")
	fmt.Println("  Provider: prompt")
	fmt.Println("   └─ (输出 prompt 而不调用 API，可通过 --prompt-only 或 IMAGE_PROVIDER=prompt 启用)")
}
