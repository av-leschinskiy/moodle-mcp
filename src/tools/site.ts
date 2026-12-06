/**
 * Site and user information: the current user, Moodle version, and enrolled courses.
 */

import { z } from 'zod';
import { WS } from '../api/functions.js';
import { getMoodleClient } from '../api/moodle-client.js';
import type { CallOptions } from '../api/moodle-client.js';
import { courseIdSchema } from '../utils/schemas.js';
import { isoTime } from '../utils/format.js';
import { PACKAGE_NAME, VERSION } from '../version.js';
import { defineTool, reqOpts } from './types.js';

interface SiteInfoResponse {
  sitename: string;
  siteurl: string;
  release?: string;
  version?: string;
  userid: number;
  username?: string;
  fullname?: string;
  functions?: { name: string }[];
  /** A value of 1 means the token's service allows file uploads via `webservice/upload.php`. */
  uploadfiles?: number;
  /** Maximum file size the user can upload, in bytes. A value of -1 means there is no limit. */
  usermaxuploadfilesize?: number;
}

interface UserCourse {
  id: number;
  shortname: string;
  fullname: string;
  visible?: number;
  startdate?: number;
  enddate?: number;
  lastaccess?: number | null;
  progress?: number | null;
  completed?: boolean;
}

export function fetchSiteInfo(options?: CallOptions): Promise<SiteInfoResponse> {
  return getMoodleClient().call<SiteInfoResponse>(WS.siteInfo, {}, options);
}

export const siteTools = {
  moodle_site_info: defineTool({
    description:
      'Who I am on the Moodle site and what the site is: user name and id, site name and ' +
      'Moodle version, version of this MCP server. missingFunctions lists API functions the ' +
      'token does not grant (tools that need them will fail). uploadFiles tells whether the ' +
      "token's service allows file uploads (needed for images in moodle_save_grade; null — " +
      'the site did not say). Start here if it is unclear whether the connection works.',
    annotations: { readOnlyHint: true, idempotentHint: true },
    inputSchema: z.object({}),
    async execute(_args, signal) {
      const info = await fetchSiteInfo(reqOpts(signal));
      const available = new Set((info.functions ?? []).map((f) => f.name));
      return {
        site: {
          name: info.sitename,
          url: info.siteurl,
          release: info.release ?? null,
          version: info.version ?? null,
        },
        user: { id: info.userid, username: info.username ?? null, fullname: info.fullname ?? null },
        server: { package: PACKAGE_NAME, version: VERSION },
        availableFunctions: Object.values(WS).filter((name) => available.has(name)),
        permissionScope:
          'Service functions are checked for the token. Moodle checks user capabilities in each course or activity when the operation runs.',
        missingFunctions: Object.values(WS).filter((name) => !available.has(name)),
        uploadFiles: info.uploadfiles === undefined ? null : info.uploadfiles === 1,
        maxUploadBytes:
          info.usermaxuploadfilesize === undefined || info.usermaxuploadfilesize < 0
            ? null
            : info.usermaxuploadfilesize,
      };
    },
  }),

  moodle_search_participants: defineTool({
    description:
      'Find enrolled participants by partial name in one course. Returns userId and fullname. Present ambiguous matches to the teacher before selecting a user.',
    annotations: { readOnlyHint: true, idempotentHint: true },
    inputSchema: z.object({
      courseId: courseIdSchema,
      query: z.string().trim().min(1),
      page: z.number().int().nonnegative().default(0),
      pageSize: z.number().int().min(1).max(100).default(20),
    }),
    async execute({ courseId, query, page, pageSize }, signal) {
      const users = await getMoodleClient().call<{ id: number; fullname: string }[]>(
        WS.searchParticipants,
        { courseid: courseId, search: query, searchanywhere: true, page, perpage: pageSize },
        reqOpts(signal),
      );
      return {
        courseId,
        page,
        possibleNextPage: users.length === pageSize ? page + 1 : null,
        items: users.map((u) => ({ userId: u.id, fullname: u.fullname })),
      };
    },
  }),

  moodle_list_courses: defineTool({
    description:
      'My courses on the Moodle site (where I am enrolled, including as a teacher): id, ' +
      'short and full name, dates, visibility. The course id is needed for ' +
      'moodle_list_assignments.',
    annotations: { readOnlyHint: true, idempotentHint: true },
    inputSchema: z.object({}),
    async execute(_args, signal) {
      const opts = reqOpts(signal);
      const { userid } = await fetchSiteInfo(opts);
      const courses = await getMoodleClient().call<UserCourse[]>(WS.userCourses, { userid }, opts);
      return {
        items: courses.map((c) => ({
          id: c.id,
          shortname: c.shortname,
          fullname: c.fullname,
          visible: c.visible !== 0,
          startsAt: isoTime(c.startdate),
          endsAt: isoTime(c.enddate),
          lastAccessAt: isoTime(c.lastaccess),
        })),
      };
    },
  }),
};
