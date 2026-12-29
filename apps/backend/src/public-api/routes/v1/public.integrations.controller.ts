import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpException,
  Param,
  Post,
  Put,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { streamUploadOptions } from '@gitroom/nestjs-libraries/upload/multer.stream.engine';
import { omit } from 'lodash';
import { ApiTags } from '@nestjs/swagger';
import { GetOrgFromRequest } from '@gitroom/nestjs-libraries/user/org.from.request';
import { GetIncludeDeletedFromRequest } from '@gitroom/nestjs-libraries/user/include.deleted.from.request';
import { GetOAuthUserIdFromRequest } from '@gitroom/nestjs-libraries/user/oauth.user.id.from.request';
import { Organization } from '@prisma/client';
import { IntegrationService } from '@gitroom/nestjs-libraries/database/prisma/integrations/integration.service';
import { CheckPolicies } from '@gitroom/backend/services/auth/permissions/permissions.ability';
import { PostsService } from '@gitroom/nestjs-libraries/database/prisma/posts/posts.service';
import { FileInterceptor } from '@nestjs/platform-express';
import { MediaService } from '@gitroom/nestjs-libraries/database/prisma/media/media.service';
import { GetPostsDto } from '@gitroom/nestjs-libraries/dtos/posts/get.posts.dto';
import { ChangePostStatusDto } from '@gitroom/nestjs-libraries/dtos/posts/change.post.status.dto';
import { UpdatePostSettingsDto } from '@gitroom/nestjs-libraries/dtos/posts/update.post.settings.dto';
import { UpdatePostAttachmentsDto } from '@gitroom/nestjs-libraries/dtos/posts/update.post.attachments.dto';
import { UpdatePostDateDto } from '@gitroom/nestjs-libraries/dtos/posts/update.post.date.dto';
import { EditPublishedPostDto } from '@gitroom/nestjs-libraries/dtos/posts/edit.published.post.dto';
import {
  AuthorizationActions,
  Sections,
} from '@gitroom/backend/services/auth/permissions/permission.exception.class';
import { VideoDto } from '@gitroom/nestjs-libraries/dtos/videos/video.dto';
import { VideoFunctionDto } from '@gitroom/nestjs-libraries/dtos/videos/video.function.dto';
import { UploadDto } from '@gitroom/nestjs-libraries/dtos/media/upload.dto';
import { GetMediaDto } from '@gitroom/nestjs-libraries/dtos/media/get.media.dto';
import { ClippingDto } from '@gitroom/nestjs-libraries/dtos/clipping/clipping.dto';
import { ConnectLinkDto } from '@gitroom/nestjs-libraries/dtos/integrations/connect.link.dto';
import { ClippingService } from '@gitroom/nestjs-libraries/database/prisma/clipping/clipping.service';
import { NotificationService } from '@gitroom/nestjs-libraries/database/prisma/notifications/notification.service';
import { GetNotificationsDto } from '@gitroom/nestjs-libraries/dtos/notifications/get.notifications.dto';
import * as Sentry from '@sentry/nestjs';
import {
  socialIntegrationList,
  IntegrationManager,
} from '@gitroom/nestjs-libraries/integrations/integration.manager';
import { getValidationSchemas } from '@gitroom/nestjs-libraries/chat/validation.schemas.helper';
import { RefreshIntegrationService } from '@gitroom/nestjs-libraries/integrations/refresh.integration.service';
import {
  NotEnoughScopes,
  RefreshToken,
} from '@gitroom/nestjs-libraries/integrations/social.abstract';
import { PostValidationException } from '@gitroom/backend/api/routes/posts.validation.exception';
import { UsersService } from '@gitroom/nestjs-libraries/database/prisma/users/users.service';
import { SuperAdminGuard } from '@gitroom/backend/services/auth/super.admin.guard';
import { timer } from '@gitroom/helpers/utils/timer';
import { ioRedis } from '@gitroom/nestjs-libraries/redis/redis.service';
import { AdminStatsService } from '@gitroom/nestjs-libraries/database/prisma/admin-stats/admin-stats.service';
import { OrganizationService } from '@gitroom/nestjs-libraries/database/prisma/organizations/organization.service';
import { GetOrgActivityDto } from '@gitroom/nestjs-libraries/dtos/analytics/get.org.activity.dto';
import { ResetCreditsDto } from '@gitroom/nestjs-libraries/dtos/billing/reset.credits.dto';
import { SubscriptionService } from '@gitroom/nestjs-libraries/database/prisma/subscriptions/subscription.service';
import dayjs from 'dayjs';
import { SignatureService } from '@gitroom/nestjs-libraries/database/prisma/signatures/signature.service';
import { SignatureDto } from '@gitroom/nestjs-libraries/dtos/signature/signature.dto';
import { SetsService } from '@gitroom/nestjs-libraries/database/prisma/sets/sets.service';
import {
  SetsDto,
  UpdateSetsDto,
} from '@gitroom/nestjs-libraries/dtos/sets/sets.dto';
import { WebhooksService } from '@gitroom/nestjs-libraries/database/prisma/webhooks/webhooks.service';
import {
  UpdateDto,
  WebhooksDto,
} from '@gitroom/nestjs-libraries/dtos/webhooks/webhooks.dto';
import { AutopostService } from '@gitroom/nestjs-libraries/database/prisma/autopost/autopost.service';
import { AutopostDto } from '@gitroom/nestjs-libraries/dtos/autopost/autopost.dto';
import { CreateTagDto } from '@gitroom/nestjs-libraries/dtos/posts/create.tag.dto';
import { IntegrationTimeDto } from '@gitroom/nestjs-libraries/dtos/integrations/integration.time.dto';
import { IntegrationNameDto } from '@gitroom/nestjs-libraries/dtos/integrations/integration.name.dto';
import { CustomerNameDto } from '@gitroom/nestjs-libraries/dtos/integrations/customer.name.dto';
import { SaveMediaInformationDto } from '@gitroom/nestjs-libraries/dtos/media/save.media.information.dto';
import { pricing } from '@gitroom/nestjs-libraries/database/prisma/subscriptions/pricing';
import { PlugDto } from '@gitroom/nestjs-libraries/dtos/plugs/plug.dto';
import { TelegramProvider } from '@gitroom/nestjs-libraries/integrations/social/telegram.provider';
import { MoltbookProvider } from '@gitroom/nestjs-libraries/integrations/social/moltbook.provider';
import { NoAuthIntegrationsController } from '@gitroom/backend/api/routes/no.auth.integrations.controller';

@ApiTags('Public API')
@Controller('/public/v1')
export class PublicIntegrationsController {
  constructor(
    private _integrationService: IntegrationService,
    private _postsService: PostsService,
    private _mediaService: MediaService,
    private _notificationService: NotificationService,
    private _integrationManager: IntegrationManager,
    private _refreshIntegrationService: RefreshIntegrationService,
    private _usersService: UsersService,
    private _adminStatsService: AdminStatsService,
    private _organizationService: OrganizationService,
    private _clippingService: ClippingService,
    private _subscriptionService: SubscriptionService,
    private _signatureService: SignatureService,
    private _setsService: SetsService,
    private _webhooksService: WebhooksService,
    private _autopostService: AutopostService,
    private _connectFinisher: NoAuthIntegrationsController
  ) {}

  @Post('/upload')
  @UseInterceptors(FileInterceptor('file', streamUploadOptions()))
  async uploadSimple(
    @GetOrgFromRequest() org: Organization,
    @UploadedFile('file') file: Express.Multer.File,
    @Body('adjust') adjust: string = 'false'
  ) {
    Sentry.metrics.count('public_api-request', 1);
    if (!file) {
      throw new HttpException({ msg: 'No file provided' }, 400);
    }

    // The name the file had on the person's device: the library shows it and
    // searches by it. Multer reads the header as latin1, clients send UTF-8.
    const utf8 = Buffer.from(file.originalname || '', 'latin1').toString('utf8');
    const originalName =
      (utf8.includes('\uFFFD') ? file.originalname : utf8) || undefined;

    if (adjust === 'true') {
      return this._mediaService.saveUploadedFile(
        org.id,
        file.filename,
        file.path,
        originalName
      );
    }

    return this._mediaService.saveFile(
      org.id,
      file.filename,
      file.path,
      originalName
    );
  }

  @Post('/upload-from-url')
  async uploadsFromUrl(
    @GetOrgFromRequest() org: Organization,
    @Body() body: UploadDto
  ) {
    Sentry.metrics.count('public_api-request', 1);
    try {
      return await this._mediaService.uploadFromUrl(
        org.id,
        body.url,
        body.adjust
      );
    } catch (err) {
      // Validation failures keep this route's { msg } error shape
      if (err instanceof BadRequestException) {
        throw new HttpException({ msg: err.message }, 400);
      }
      throw err;
    }
  }

  @Get('/find-slot/:id')
  async findSlotIntegration(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id?: string
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return { date: await this._postsService.findFreeDateTime(org.id, id) };
  }

  @Get('/posts')
  async getPosts(
    @GetOrgFromRequest() org: Organization,
    @Query() query: GetPostsDto
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return this._postsService.getPostsPage(org.id, query, 100);
  }

  @Post('/posts')
  @CheckPolicies([AuthorizationActions.Create, Sections.POSTS_PER_MONTH])
  async createPost(
    @GetOrgFromRequest() org: Organization,
    @Body() rawBody: any
  ) {
    Sentry.metrics.count('public_api-request', 1);
    const body = await this._postsService.mapTypeToPost(
      {
        ...rawBody,
        // a date per channel is a dashboard feature, the public API keeps one
        // date for the whole request. Automations are not part of the public
        // API yet.
        posts: Array.isArray(rawBody?.posts)
          ? rawBody.posts.map((post: any) => omit(post, 'date', 'automationId'))
          : rawBody?.posts,
      },
      org.id,
      rawBody?.type === 'draft' || true
    );
    body.type = rawBody.type;

    if (
      process.env.RESTRICT_UPLOAD_DOMAINS &&
      body.posts.some((p) =>
        p.value.some((a) =>
          a.image.some(
            (i) => i.path.indexOf(process.env.RESTRICT_UPLOAD_DOMAINS) === -1
          )
        )
      )
    ) {
      throw new HttpException(
        {
          msg: `All media must be uploaded through our upload API route and contain the domain: ${process.env.RESTRICT_UPLOAD_DOMAINS}`,
        },
        400
      );
    }

    // Server-side validation — same rules as the dashboard, surfaced as a
    // readable 400 (see PostValidationExceptionFilter).
    const validation = await this._postsService.validatePosts(
      org.id,
      body.posts
    );

    const fail = (item: (typeof validation)[number], error: string) => {
      throw new PostValidationException({
        provider: item.identifier,
        name: item.name,
        error,
      });
    };

    for (const item of validation) {
      if (item.emptyContent) {
        fail(
          item,
          'Your post should have at least one character or one image.'
        );
      }
    }

    if (body.type !== 'draft') {
      for (const item of validation) {
        if (!item.valid) {
          fail(item, item.settingsError || 'Please fix your settings');
        }
        if (item.errors !== true) {
          fail(item, item.errors as string);
        }
        if (item.tooLong) {
          fail(item, 'post is too long, please fix it');
        }
      }
    }

    const allowedCreationMethods = ['CLI', 'API'] as const;
    const creationMethod = allowedCreationMethods.includes(
      rawBody.creationMethod
    )
      ? (rawBody.creationMethod as 'CLI' | 'API')
      : 'API';

    return this._postsService.createPost(org.id, body, creationMethod);
  }

  @Delete('/posts/:id')
  async deletePost(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string,
    @Query('platform') platform?: string
  ) {
    Sentry.metrics.count('public_api-request', 1);
    const getPostById = await this._postsService.getPost(org.id, id);
    // ?platform=true also removes the published post from the platform
    return this._postsService.deletePost(
      org.id,
      getPostById.group,
      platform === 'true'
    );
  }

  @Delete('/posts/group/:group')
  deletePostByGroup(
    @GetOrgFromRequest() org: Organization,
    @Param('group') group: string
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return this._postsService.deletePost(org.id, group);
  }

  @Get('/is-connected')
  async getActiveIntegrations(@GetOrgFromRequest() org: Organization) {
    Sentry.metrics.count('public_api-request', 1);
    return { connected: true };
  }

  @Get('/media')
  async getMedia(
    @GetOrgFromRequest() org: Organization,
    @Query() query: GetMediaDto
  ) {
    Sentry.metrics.count('public_api-request', 1);
    const { pages, results } = await this._mediaService.getMedia(
      org.id,
      query.page,
      query.search
    );

    return {
      pages,
      results: results.map((p) => ({
        id: p.id,
        name: p.name,
        originalName: p.originalName,
        path: p.path,
        alt: p.alt,
        createdAt: p.createdAt,
      })),
    };
  }

  @Get('/media/:id/status')
  async getMediaStatus(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return this._mediaService.getMediaUploadStatus(org.id, id);
  }

  // `user` is only known for OAuth app tokens; an API key belongs to the
  // whole organization
  @Get('/me')
  async getMe(
    @GetOrgFromRequest() org: Organization,
    @GetOAuthUserIdFromRequest() userId?: string
  ) {
    Sentry.metrics.count('public_api-request', 1);
    const user = userId ? await this._usersService.getPersonal(userId) : null;

    return {
      organization: { id: org.id, name: org.name },
      user: user
        ? { id: user.id, name: user.name, picture: user.picture?.path || null }
        : null,
    };
  }

  @Get('/groups')
  async listGroups(@GetOrgFromRequest() org: Organization) {
    Sentry.metrics.count('public_api-request', 1);
    return (await this._integrationService.customers(org.id)).map(
      (customer) => ({
        id: customer.id,
        name: customer.name,
      })
    );
  }

  @Get('/integrations')
  async listIntegration(
    @GetOrgFromRequest() org: Organization,
    @Query('group') group?: string
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return (await this._integrationService.getIntegrationsList(org.id))
      .filter((integration) => !group || integration.customer?.id === group)
      .map((integration) => ({
        id: integration.id,
        name: integration.customName || integration.name,
        identifier: integration.providerIdentifier,
        picture: integration.picture,
        disabled: integration.disabled,
        profile: integration.profile,
        reconnectSuggested:
          this._integrationService.reconnectSuggested(integration),
        customer: integration.customer
          ? {
              id: integration.customer.id,
              name: integration.customer.name,
            }
          : undefined,
        // the name the platform gave, next to the one set here
        platformName: integration.name,
        time: JSON.parse(integration.postingTimes || '[]'),
        additionalSettings: integration.additionalSettings || '[]',
      }));
  }

  @Get('/social/:integration')
  @CheckPolicies([AuthorizationActions.Create, Sections.CHANNEL])
  async getIntegrationUrl(
    @Param('integration') integration: string,
    @Query('refresh') refresh: string,
    @GetOrgFromRequest() org: Organization
  ) {
    Sentry.metrics.count('public_api-request', 1);
    if (
      !this._integrationManager
        .getAllowedSocialsIntegrations()
        .includes(integration)
    ) {
      throw new HttpException({ msg: 'Integration not allowed' }, 400);
    }

    // A provider migrated via MIGRATE_PROVIDERS reconnects through its target
    // provider's OAuth: the callback lands on the target and the channel is
    // migrated in place (see migrateIntegration).
    const migrateTo = refresh
      ? this._integrationManager.getMigrationTarget(integration)
      : undefined;

    const integrationProvider = this._integrationManager.getSocialIntegration(
      migrateTo || integration
    );

    if (integrationProvider.externalUrl) {
      throw new HttpException(
        {
          msg: 'This integration requires an external URL and is not supported via the public API',
        },
        400
      );
    }

    try {
      const { codeVerifier, state, url } =
        await integrationProvider.generateAuthUrl();

      if (refresh) {
        // The callback matches the channel by its provider account id, while
        // API callers only know the integration id.
        const existing = await this._integrationService.getIntegrationById(
          org.id,
          refresh
        );
        await ioRedis.set(
          `refresh:${state}`,
          existing?.internalId || refresh,
          'EX',
          3600
        );
      }

      await ioRedis.set(`organization:${state}`, org.id, 'EX', 3600);
      await ioRedis.set(`login:${state}`, codeVerifier, 'EX', 3600);
      await ioRedis.set(
        `provider:${state}`,
        integrationProvider.identifier,
        'EX',
        3600
      );

      return { url };
    } catch (err) {
      throw new HttpException({ msg: 'Failed to generate auth URL' }, 500);
    }
  }

  // Unlike /social/:integration, the URL is a Postiz page: the person reads
  // what connecting the channel means before they are sent to the platform.
  // The channel limit is checked again when they continue from that page
  @Post('/integrations/connect')
  @CheckPolicies([AuthorizationActions.Create, Sections.CHANNEL])
  async createConnectLink(
    @GetOrgFromRequest() org: Organization,
    @Body() body: ConnectLinkDto
  ) {
    Sentry.metrics.count('public_api-request', 1);
    try {
      return await this._integrationService.createConnectLink(
        org.id,
        body.integration,
        body.redirectUrl,
        body.allowMultiple
      );
    } catch (err) {
      // Refused integrations keep this route's { msg } error shape
      if (err instanceof HttpException) {
        throw new HttpException({ msg: err.message }, err.getStatus());
      }
      throw err;
    }
  }

  @Get('/users')
  @UseGuards(SuperAdminGuard)
  async listUsers(
    @GetOrgFromRequest() org: Organization,
    @Query('name') name: string
  ) {
    Sentry.metrics.count('public_api-request', 1);
    const term = name?.trim();

    if (!term) {
      throw new HttpException({ msg: 'A search term is required' }, 400);
    }

    return this._usersService.getImpersonateUser(term);
  }

  @Get('/debug/posts/:id')
  @UseGuards(SuperAdminGuard)
  async getPostTimeline(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string
  ) {
    Sentry.metrics.count('public_api-request', 1);
    const timeline = await this._postsService.getPostTimeline(id, org.id);

    if (!timeline) {
      throw new HttpException({ msg: 'Post not found' }, 404);
    }

    return timeline;
  }

  @Get('/debug/account')
  @UseGuards(SuperAdminGuard)
  async getAccountOverview(@GetOrgFromRequest() org: Organization) {
    Sentry.metrics.count('public_api-request', 1);
    const account = await this._organizationService.getAccountOverview(org.id);

    if (!account) {
      throw new HttpException({ msg: 'Organization not found' }, 404);
    }

    return account;
  }

  @Get('/debug/channels')
  @UseGuards(SuperAdminGuard)
  async getChannelHealth(
    @GetOrgFromRequest() org: Organization,
    @GetIncludeDeletedFromRequest() includeDeleted: boolean
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return this._integrationService.getChannelHealth(org.id, includeDeleted);
  }

  @Get('/debug/activity')
  @UseGuards(SuperAdminGuard)
  async getOrgActivity(
    @GetOrgFromRequest() org: Organization,
    @GetIncludeDeletedFromRequest() includeDeleted: boolean,
    @Query() query: GetOrgActivityDto
  ) {
    Sentry.metrics.count('public_api-request', 1);

    const from = query.from ? dayjs(query.from) : dayjs().subtract(30, 'day');
    const to = query.to ? dayjs(query.to) : dayjs();

    return this._adminStatsService.getOrgActivity({
      organizationId: org.id,
      from: from.startOf('day').toDate(),
      to: to.endOf('day').toDate(),
      includeDeleted,
    });
  }

  @Post('/credits/reset')
  @UseGuards(SuperAdminGuard)
  async resetCredits(
    @GetOrgFromRequest() org: Organization,
    @Body() body: ResetCreditsDto
  ) {
    Sentry.metrics.count('public_api-request', 1);
    const reset = await this._subscriptionService.resetCredits(
      org.id,
      body.type
    );

    if (!reset) {
      throw new HttpException({ msg: 'No subscription found' }, 404);
    }

    return reset;
  }

  @Get('/notifications')
  async getNotifications(
    @GetOrgFromRequest() org: Organization,
    @Query() query: GetNotificationsDto
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return this._notificationService.getNotificationsPaginated(
      org.id,
      query.page ?? 0
    );
  }

  @Post('/generate-video')
  generateVideo(
    @GetOrgFromRequest() org: Organization,
    @Body() body: VideoDto
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return this._mediaService.generateVideo(org, body);
  }

  @Post('/video/function')
  videoFunction(@Body() body: VideoFunctionDto) {
    Sentry.metrics.count('public_api-request', 1);
    return this._mediaService.videoFunction(
      body.identifier,
      body.functionName,
      body.params
    );
  }

  @Post('/clipping')
  startClipping(
    @GetOrgFromRequest() org: Organization,
    @Body() body: ClippingDto
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return this._clippingService.startClipping(org, body);
  }

  @Get('/clipping')
  getClippings(
    @GetOrgFromRequest() org: Organization,
    @Query('page') page: number
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return this._clippingService.getClippings(org.id, page);
  }

  @Get('/clipping/:id')
  getClipping(@GetOrgFromRequest() org: Organization, @Param('id') id: string) {
    Sentry.metrics.count('public_api-request', 1);
    return this._clippingService.getClipping(org.id, id);
  }

  @Delete('/integrations/:id')
  async deleteChannel(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string
  ) {
    Sentry.metrics.count('public_api-request', 1);
    const isTherePosts = await this._integrationService.getPostsForChannel(
      org.id,
      id
    );
    if (isTherePosts.length) {
      for (const post of isTherePosts) {
        this._postsService.deletePost(org.id, post.group).catch(() => {});
      }
    }

    return this._integrationService.deleteChannel(org.id, id);
  }

  @Get('/integration-settings/:id')
  async getIntegrationSettings(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string
  ) {
    Sentry.metrics.count('public_api-request', 1);
    const loadIntegration = await this._integrationService.getIntegrationById(
      org.id,
      id
    );

    if (!loadIntegration) {
      throw new HttpException({ msg: 'Integration not found' }, 404);
    }

    const verified =
      JSON.parse(loadIntegration.additionalSettings || '[]')?.find(
        (p: any) => p?.title === 'Verified'
      )?.value || false;

    const integration = socialIntegrationList.find(
      (p) => p.identifier === loadIntegration.providerIdentifier
    )!;

    if (!integration) {
      return {
        output: { rules: '', maxLength: 0, settings: {}, tools: [] as any[] },
      };
    }

    const maxLength = integration.maxLength(verified);
    const schemas = !integration.dto
      ? false
      : getValidationSchemas()[integration.dto.name];
    const tools = this._integrationManager.getAllTools();
    const rules = this._integrationManager.getAllRulesDescription();

    return {
      output: {
        rules: rules[integration.identifier],
        maxLength,
        settings: !schemas ? 'No additional settings required' : schemas,
        tools: tools[integration.identifier],
      },
    };
  }

  @Get('/posts/:id/missing')
  async getMissingContent(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return this._postsService.getMissingContent(org.id, id);
  }

  @Put('/posts/:id/settings')
  async updatePostSettings(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string,
    @Body() body: UpdatePostSettingsDto
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return this._postsService.updatePostSettings(
      org.id,
      id,
      body.settings,
      'API'
    );
  }

  @Put('/posts/:id/attachments')
  async updatePostAttachments(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string,
    @Body() body: UpdatePostAttachmentsDto
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return this._postsService.updatePostAttachments(
      org.id,
      id,
      body.attachments,
      'API'
    );
  }

  @Put('/posts/:id/date')
  async updatePostDate(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string,
    @Body() body: UpdatePostDateDto
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return this._postsService.updatePostDate(
      org.id,
      id,
      body.date,
      body.timezone
    );
  }

  // changes the text of a published post, on its platform and here
  @Put('/posts/:id/content')
  async editPublishedPost(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string,
    @Body() body: EditPublishedPostDto
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return this._postsService.editPublishedPost(org.id, id, body.content);
  }

  @Put('/posts/:id/status')
  async changePostStatus(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string,
    @Body() body: ChangePostStatusDto
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return this._postsService.changePostStatus(org.id, id, body.status);
  }

  @Put('/posts/:id/release-id')
  async updateReleaseId(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string,
    @Body('releaseId') releaseId: string
  ) {
    Sentry.metrics.count('public_api-request', 1);
    // the batch only links the posts in the dashboard
    const { batchId, ...post } = await this._postsService.updateReleaseId(
      org.id,
      id,
      releaseId
    );
    return post;
  }

  @Get('/analytics/:integration')
  async getAnalytics(
    @GetOrgFromRequest() org: Organization,
    @Param('integration') integration: string,
    @Query('date') date: string
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return this._integrationService.checkAnalytics(org, integration, date);
  }

  @Get('/analytics/post/:postId')
  async getPostAnalytics(
    @GetOrgFromRequest() org: Organization,
    @Param('postId') postId: string,
    @Query('date') date: string
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return this._postsService.checkPostAnalytics(org.id, postId, +date);
  }

  @Post('/integration-trigger/:id')
  async triggerIntegrationTool(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string,
    @Body() body: { methodName: string; data: Record<string, string> }
  ) {
    Sentry.metrics.count('public_api-request', 1);
    const getIntegration = await this._integrationService.getIntegrationById(
      org.id,
      id
    );

    if (!getIntegration) {
      throw new HttpException({ msg: 'Integration not found' }, 404);
    }

    const integrationProvider = socialIntegrationList.find(
      (p) => p.identifier === getIntegration.providerIdentifier
    )!;

    if (!integrationProvider) {
      throw new HttpException({ msg: 'Integration provider not found' }, 404);
    }

    const tools = this._integrationManager.getAllTools();
    if (
      // @ts-ignore
      !tools[integrationProvider.identifier]?.some(
        (p: any) => p.methodName === body.methodName
      ) ||
      // @ts-ignore
      !integrationProvider[body.methodName]
    ) {
      throw new HttpException({ msg: 'Tool not found' }, 404);
    }

    while (true) {
      try {
        // @ts-ignore
        const result = await integrationProvider[body.methodName](
          getIntegration.token,
          body.data || {},
          getIntegration.internalId,
          getIntegration
        );

        return { output: result };
      } catch (err) {
        if (err instanceof RefreshToken) {
          const data = await this._refreshIntegrationService.refresh(
            getIntegration
          );

          if (!data) {
            await this._integrationService.disconnectChannel(
              org.id,
              getIntegration
            );
            throw new HttpException(
              { msg: 'Channel disconnected due to expired token' },
              401
            );
          }

          const { accessToken } = data;

          if (accessToken) {
            getIntegration.token = accessToken;

            if (integrationProvider.refreshWait) {
              await timer(10000);
            }

            continue;
          }
        }
        throw new HttpException({ msg: 'Unexpected error' }, 500);
      }
    }
  }

  // What the dashboard does for an organization, for an app that works
  // through an API key instead: each route is one call into the service the
  // dashboard's own controller uses, with the key's organization. Plans are
  // the calling app's business, so no policy is checked here.

  // An update or delete of a row the organization does not have
  private async own<T>(run: Promise<T>) {
    try {
      return await run;
    } catch (err) {
      if ((err as { code?: string })?.code === 'P2025') {
        throw new HttpException({ msg: 'Not found' }, 404);
      }
      throw err;
    }
  }

  // A post with every item of its thread, its tags and its settings
  @Get('/posts/:id')
  getPost(@GetOrgFromRequest() org: Organization, @Param('id') id: string) {
    Sentry.metrics.count('public_api-request', 1);
    return this._postsService.getPost(org.id, id);
  }

  @Get('/tags')
  async getTags(@GetOrgFromRequest() org: Organization) {
    Sentry.metrics.count('public_api-request', 1);
    return { tags: await this._postsService.getTags(org.id) };
  }

  @Post('/tags')
  createTag(@GetOrgFromRequest() org: Organization, @Body() body: CreateTagDto) {
    Sentry.metrics.count('public_api-request', 1);
    return this._postsService.createTag(org.id, body);
  }

  @Put('/tags/:id')
  editTag(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string,
    @Body() body: CreateTagDto
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return this.own(this._postsService.editTag(id, org.id, body));
  }

  @Delete('/tags/:id')
  deleteTag(@GetOrgFromRequest() org: Organization, @Param('id') id: string) {
    Sentry.metrics.count('public_api-request', 1);
    return this.own(this._postsService.deleteTag(id, org.id));
  }

  @Get('/signatures')
  getSignatures(@GetOrgFromRequest() org: Organization) {
    Sentry.metrics.count('public_api-request', 1);
    return this._signatureService.getSignaturesByOrgId(org.id);
  }

  @Post('/signatures')
  createSignature(
    @GetOrgFromRequest() org: Organization,
    @Body() body: SignatureDto
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return this._signatureService.createOrUpdateSignature(org.id, body);
  }

  @Put('/signatures/:id')
  async updateSignature(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string,
    @Body() body: SignatureDto
  ) {
    Sentry.metrics.count('public_api-request', 1);
    // the service would write a new one under an id it does not find
    const mine = await this._signatureService.getSignaturesByOrgId(org.id);
    if (!mine.some((signature) => signature.id === id)) {
      throw new HttpException({ msg: 'Not found' }, 404);
    }
    return this._signatureService.createOrUpdateSignature(org.id, body, id);
  }

  @Delete('/signatures/:id')
  deleteSignature(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return this.own(this._signatureService.deleteSignature(org.id, id));
  }

  @Get('/sets')
  getSets(@GetOrgFromRequest() org: Organization) {
    Sentry.metrics.count('public_api-request', 1);
    return this._setsService.getSets(org.id);
  }

  @Post('/sets')
  createSet(@GetOrgFromRequest() org: Organization, @Body() body: SetsDto) {
    Sentry.metrics.count('public_api-request', 1);
    return this._setsService.createSet(org.id, body);
  }

  @Put('/sets')
  async updateSet(
    @GetOrgFromRequest() org: Organization,
    @Body() body: UpdateSetsDto
  ) {
    Sentry.metrics.count('public_api-request', 1);
    // the service would write a new one under an id it does not find
    const mine = await this._setsService.getSets(org.id);
    if (!mine.some((set) => set.id === body.id)) {
      throw new HttpException({ msg: 'Not found' }, 404);
    }
    return this._setsService.createSet(org.id, body);
  }

  @Delete('/sets/:id')
  deleteSet(@GetOrgFromRequest() org: Organization, @Param('id') id: string) {
    Sentry.metrics.count('public_api-request', 1);
    return this.own(this._setsService.deleteSet(org.id, id));
  }

  // Posting times of a channel, in minutes after midnight UTC
  @Post('/integrations/:id/time')
  setIntegrationTime(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string,
    @Body() body: IntegrationTimeDto
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return this.own(this._integrationService.setTimes(org.id, id, body));
  }

  // The name a channel is shown under here; an empty one gives the platform's back
  @Put('/integrations/:id/name')
  setIntegrationName(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string,
    @Body() body: IntegrationNameDto
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return this.own(
      this._integrationService.updateCustomName(org.id, id, body.name)
    );
  }

  @Post('/integrations/:id/disable')
  disableIntegration(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return this.own(this._integrationService.disableChannel(org.id, id));
  }

  @Post('/integrations/:id/enable')
  enableIntegration(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return this.own(
      this._integrationService.enableChannel(
        org.id,
        // @ts-ignore
        org?.subscription?.totalChannels || pricing.FREE.channel,
        id
      )
    );
  }

  // A provider's own preferences for a channel, as the JSON list it defines
  @Post('/integrations/:id/settings')
  async setIntegrationSettings(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string,
    @Body('additionalSettings') body: string
  ) {
    Sentry.metrics.count('public_api-request', 1);
    if (typeof body !== 'string') {
      throw new HttpException({ msg: 'Invalid body' }, 400);
    }
    await this.own(
      this._integrationService.updateProviderSettings(org.id, id, body)
    );
    return { id };
  }

  // Puts a channel in the group of this name, making the group when it is
  // new; an empty name takes the channel out of its group. By name only: the
  // service's change by group id does not check whose group it is.
  @Put('/integrations/:id/group')
  async setIntegrationGroup(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string,
    @Body('name') name: string
  ) {
    Sentry.metrics.count('public_api-request', 1);
    if (typeof name !== 'string') {
      throw new HttpException({ msg: 'Invalid body' }, 400);
    }
    // the service makes the group before it looks for the channel
    if (!(await this._integrationService.getIntegrationById(org.id, id))) {
      throw new HttpException({ msg: 'Not found' }, 404);
    }
    return this.own(
      this._integrationService.updateOnCustomerName(org.id, id, name.trim())
    );
  }

  @Put('/groups/:id')
  renameGroup(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string,
    @Body() body: CustomerNameDto
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return this.own(
      this._integrationService.updateCustomerName(org.id, id, body.name)
    );
  }

  @Delete('/media/:id')
  deleteMedia(@GetOrgFromRequest() org: Organization, @Param('id') id: string) {
    Sentry.metrics.count('public_api-request', 1);
    return this.own(this._mediaService.deleteMedia(org.id, id));
  }

  // A file's alternative text, and a video's thumbnail
  @Post('/media/information')
  saveMediaInformation(
    @GetOrgFromRequest() org: Organization,
    @Body() body: SaveMediaInformationDto
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return this.own(this._mediaService.saveMediaInformation(org.id, body));
  }

  @Get('/webhooks')
  getWebhooks(@GetOrgFromRequest() org: Organization) {
    Sentry.metrics.count('public_api-request', 1);
    return this._webhooksService.getWebhooks(org.id);
  }

  @Post('/webhooks')
  createWebhook(
    @GetOrgFromRequest() org: Organization,
    @Body() body: WebhooksDto
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return this._webhooksService.createWebhook(org.id, body);
  }

  @Put('/webhooks')
  updateWebhook(
    @GetOrgFromRequest() org: Organization,
    @Body() body: UpdateDto
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return this._webhooksService.updateWebhook(org.id, body);
  }

  @Delete('/webhooks/:id')
  deleteWebhook(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return this.own(this._webhooksService.deleteWebhook(org.id, id));
  }

  @Get('/autopost')
  getAutoposts(@GetOrgFromRequest() org: Organization) {
    Sentry.metrics.count('public_api-request', 1);
    return this._autopostService.getAutoposts(org.id);
  }

  @Post('/autopost')
  createAutopost(
    @GetOrgFromRequest() org: Organization,
    @Body() body: AutopostDto
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return this._autopostService.createAutopost(org.id, body);
  }

  @Put('/autopost/:id')
  async updateAutopost(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string,
    @Body() body: AutopostDto
  ) {
    Sentry.metrics.count('public_api-request', 1);
    // the service would write a new one under an id it does not find
    const mine = await this._autopostService.getAutoposts(org.id);
    if (!mine.some((autopost) => autopost.id === id)) {
      throw new HttpException({ msg: 'Not found' }, 404);
    }
    return this._autopostService.createAutopost(org.id, body, id);
  }

  @Delete('/autopost/:id')
  deleteAutopost(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return this.own(this._autopostService.deleteAutopost(org.id, id));
  }

  @Post('/autopost/:id/active')
  setAutopostActive(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string,
    @Body('active') active: boolean
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return this.own(
      this._autopostService.changeActive(org.id, id, active === true)
    );
  }

  // The published posts of a channel with the numbers the platform gives each
  @Get('/analytics/:integration/posts')
  getIntegrationPostsAnalytics(
    @GetOrgFromRequest() org: Organization,
    @Param('integration') integration: string,
    @Query('date') date: string
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return this._postsService.getChannelPostsAnalytics(
      org.id,
      integration,
      +date
    );
  }

  // A channel of the key's organization that is not deleted
  private async ownChannel(orgId: string, id: string) {
    const channel = await this._integrationService.getIntegrationById(
      orgId,
      id
    );
    if (!channel || channel.deletedAt) {
      throw new HttpException({ msg: 'Not found' }, 404);
    }
    return channel;
  }

  // Automations: what a channel does by itself once a post is out (repost or
  // comment at N likes). Saved plugs run from the post workflow.
  @Get('/plugs')
  getPlugs() {
    Sentry.metrics.count('public_api-request', 1);
    return { plugs: this._integrationManager.getAllPlugs() };
  }

  @Get('/integrations/:id/plugs')
  async getChannelPlugs(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string
  ) {
    Sentry.metrics.count('public_api-request', 1);
    await this.ownChannel(org.id, id);
    return this._integrationService.getPlugsByIntegrationId(org.id, id);
  }

  // createOrUpdatePlug does not check that the channel is the organization's,
  // and the post workflow runs the function by name: both are checked here
  @Post('/integrations/:id/plugs')
  async saveChannelPlug(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string,
    @Body() body: PlugDto
  ) {
    Sentry.metrics.count('public_api-request', 1);
    const channel = await this.ownChannel(org.id, id);
    const known = this._integrationManager
      .getAllPlugs()
      .find((p) => p.identifier === channel.providerIdentifier)
      ?.plugs.some((p: { methodName: string }) => p.methodName === body.func);
    if (!known) {
      throw new HttpException(
        { msg: 'This channel has no automation of that name' },
        400
      );
    }
    return this._integrationService.createOrUpdatePlug(org.id, id, body);
  }

  @Put('/plugs/:id/activate')
  setPlugActive(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string,
    @Body('status') status: boolean
  ) {
    Sentry.metrics.count('public_api-request', 1);
    return this.own(
      this._integrationService.changePlugActivation(org.id, id, status === true)
    );
  }

  // What other channels can do after a post of this platform (the keys that
  // choose them travel in the post's settings)
  @Get('/internal-plugs/:identifier')
  getInternalPlugs(@Param('identifier') identifier: string) {
    Sentry.metrics.count('public_api-request', 1);
    if (
      !this._integrationManager.getAllowedSocialsIntegrations().includes(identifier)
    ) {
      throw new HttpException({ msg: 'Not found' }, 404);
    }
    const { internalPlugs } = this._integrationManager.getInternalPlugs(identifier);
    return {
      internalPlugs: internalPlugs.map((p: any) => ({
        ...p,
        fields: p.fields.map((f: any) => ({
          ...f,
          validation: f?.validation?.toString(),
        })),
      })),
    };
  }

  // How each platform connects. The same list the dashboard's add-channel
  // screen is built from, hidden providers left out.
  @Get('/providers')
  async getProviders() {
    Sentry.metrics.count('public_api-request', 1);
    const { social } = await this._integrationManager.getAllIntegrations();
    const linkable = this._integrationManager.getLinkableSocialsIntegrations();
    return social.map((p) => {
      const customFields = 'customFields' in p ? p.customFields : undefined;
      return {
        identifier: p.identifier,
        name: p.name,
        connect: linkable.includes(p.identifier)
          ? 'link'
          : customFields
          ? 'fields'
          : p.identifier === 'telegram' || p.identifier === 'moltbook'
          ? p.identifier
          : 'other',
        ...(customFields ? { customFields } : {}),
      };
    });
  }

  // The connect of the credential and web3 providers is finished by the code
  // the dashboard's connect page runs (channel limit, "already connected as
  // another channel", reconnect rules). Only what the person typed is
  // different, and it never goes into a message or a log here.
  private async finishConnect(
    identifier: string,
    state: string,
    code: string,
    refresh?: string
  ) {
    try {
      const saved = await this._connectFinisher.connectSocialInternal(
        identifier,
        { state, code, timezone: '0', refresh, confirmed: true },
        {} as any
      );
      return { id: saved.id };
    } catch (err) {
      if (err instanceof NotEnoughScopes) {
        throw new HttpException({ msg: err.message }, 400);
      }
      throw new HttpException(
        {
          msg:
            (err instanceof HttpException && err.message) ||
            'Could not connect this channel',
        },
        400
      );
    }
  }

  private async startConnectState(
    orgId: string,
    provider: { identifier: string },
    state: string,
    codeVerifier: string,
    refresh?: string
  ) {
    await ioRedis.set(`organization:${state}`, orgId, 'EX', 3600);
    await ioRedis.set(`login:${state}`, codeVerifier, 'EX', 3600);
    await ioRedis.set(`provider:${state}`, provider.identifier, 'EX', 3600);
    if (refresh) {
      await ioRedis.set(`refresh:${state}`, refresh, 'EX', 3600);
    }
  }

  private async endConnectState(state: string) {
    await ioRedis.del(
      `organization:${state}`,
      `login:${state}`,
      `provider:${state}`,
      `refresh:${state}`
    );
  }

  @Post('/integrations/:provider/credentials')
  @CheckPolicies([AuthorizationActions.Create, Sections.CHANNEL])
  async connectWithCredentials(
    @GetOrgFromRequest() org: Organization,
    @Param('provider') identifier: string,
    @Body() body: { fields?: Record<string, unknown>; refresh?: string }
  ) {
    Sentry.metrics.count('public_api-request', 1);
    const manager = this._integrationManager;
    const provider =
      manager.getAllowedSocialsIntegrations().includes(identifier) &&
      !manager.isHiddenProvider(identifier)
        ? manager.getSocialIntegration(identifier)
        : undefined;
    if (!provider || !(provider.customFields || identifier === 'moltbook')) {
      throw new HttpException(
        { msg: 'This channel type does not connect with typed details' },
        400
      );
    }

    const typed = body?.fields;
    if (!typed || typeof typed !== 'object' || Array.isArray(typed)) {
      throw new HttpException({ msg: 'fields must be an object' }, 400);
    }

    // the code the dashboard's form sends: the typed fields as base64 JSON
    // (a missing one takes the form's default), moltbook's key as it is
    let code: string;
    if (provider.customFields) {
      const picked: Record<string, string> = {};
      for (const field of await provider.customFields()) {
        const value = typed[field.key] ?? field.defaultValue;
        if (typeof value !== 'string') {
          throw new HttpException(
            { msg: `The field ${field.key} is missing` },
            400
          );
        }
        picked[field.key] = value;
      }
      code = Buffer.from(JSON.stringify(picked)).toString('base64');
    } else {
      if (typeof typed.apiKey !== 'string' || !typed.apiKey) {
        throw new HttpException({ msg: 'The field apiKey is missing' }, 400);
      }
      code = typed.apiKey;
    }

    // a reconnect: a channel of this organization on the same platform
    let refresh: string | undefined;
    if (body.refresh) {
      if (typeof body.refresh !== 'string') {
        throw new HttpException({ msg: 'refresh must be a channel id' }, 400);
      }
      const channel = await this.ownChannel(org.id, body.refresh);
      if (channel.providerIdentifier !== identifier) {
        throw new HttpException(
          { msg: 'That channel belongs to another platform' },
          400
        );
      }
      refresh = channel.internalId;
    }

    const { state, codeVerifier } = await provider.generateAuthUrl();
    await this.startConnectState(org.id, provider, state, codeVerifier, refresh);
    try {
      return await this.finishConnect(identifier, state, code, refresh);
    } finally {
      // a typed connect is one try: the caller sends the details again
      await this.endConnectState(state);
    }
  }

  // Telegram: add the bot to the chat, send it the word, then connect. What
  // links a chat to this call is the word: whoever sends it to the bot owns
  // the chat that comes back, and only the call that made the word knows it.
  @Get('/integrations/telegram/link')
  @CheckPolicies([AuthorizationActions.Create, Sections.CHANNEL])
  async getTelegramLink(@GetOrgFromRequest() org: Organization) {
    Sentry.metrics.count('public_api-request', 1);
    const telegram = new TelegramProvider();
    let links: Awaited<ReturnType<TelegramProvider['getBotLinks']>>;
    try {
      links = await telegram.getBotLinks();
    } catch {
      throw new HttpException(
        { msg: 'Telegram is not set up on this engine' },
        400
      );
    }
    const { state, codeVerifier } = await telegram.generateAuthUrl();
    await this.startConnectState(org.id, telegram, state, codeVerifier);
    return { ...links, word: codeVerifier, state };
  }

  // Same as the dashboard's route: it reads the bot's updates (all of them,
  // the bot is shared) and answers only for the word that was asked for.
  @Get('/integrations/telegram/updates')
  async getTelegramUpdates(@Query() query: { word?: string; id?: string }) {
    Sentry.metrics.count('public_api-request', 1);
    if (!query.word || typeof query.word !== 'string') {
      throw new HttpException({ msg: 'word is missing' }, 400);
    }
    try {
      return await new TelegramProvider().getBotId({
        word: query.word,
        ...(query.id ? { id: Number(query.id) } : {}),
      });
    } catch {
      throw new HttpException({ msg: 'Telegram did not answer' }, 400);
    }
  }

  @Post('/integrations/telegram/connect')
  @CheckPolicies([AuthorizationActions.Create, Sections.CHANNEL])
  async connectTelegram(
    @GetOrgFromRequest() org: Organization,
    @Body() body: { state?: string; chatId?: number | string }
  ) {
    Sentry.metrics.count('public_api-request', 1);
    const { state, chatId } = body || {};
    if (typeof state !== 'string' || !state || !chatId) {
      throw new HttpException({ msg: 'state and chatId are needed' }, 400);
    }
    // the state belongs to the organization that asked for the link
    if (
      (await ioRedis.get(`organization:${state}`)) !== org.id ||
      (await ioRedis.get(`provider:${state}`)) !== 'telegram'
    ) {
      throw new HttpException({ msg: 'Not found' }, 404);
    }
    const saved = await this.finishConnect('telegram', state, String(chatId));
    await this.endConnectState(state);
    return saved;
  }

  @Post('/integrations/moltbook/register')
  async registerMoltbook(
    @Body() body: { name?: string; description?: string }
  ) {
    Sentry.metrics.count('public_api-request', 1);
    if (typeof body?.name !== 'string' || typeof body?.description !== 'string') {
      throw new HttpException({ msg: 'name and description are needed' }, 400);
    }
    try {
      const result = await new MoltbookProvider().registerAgent(
        body.name,
        body.description
      );
      return {
        apiKey: result.api_key,
        claimUrl: result.claim_url,
        verificationCode: result.verification_code,
      };
    } catch (err: any) {
      throw new HttpException(
        { msg: err?.message || 'Registration failed' },
        400
      );
    }
  }

  // The key goes in the body, not the address: addresses end up in access logs
  @Post('/integrations/moltbook/status')
  @HttpCode(200)
  async getMoltbookStatus(@Body('apiKey') apiKey: string) {
    Sentry.metrics.count('public_api-request', 1);
    if (typeof apiKey !== 'string' || !apiKey) {
      throw new HttpException({ msg: 'apiKey is needed' }, 400);
    }
    try {
      const result = await new MoltbookProvider().checkAgentStatus(apiKey);
      return { claimed: result?.status === 'claimed' };
    } catch {
      return { claimed: false };
    }
  }
}
