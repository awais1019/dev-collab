import { Router } from "express";
import * as teamController from "../controllers/team.controller.js";
import { validate } from "../middlewares/validate.middleware.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";

import {
  createTeamSchema,
  updateTeamSchema,
  addMemberSchema,
  updateMemberRoleSchema,
} from "@dev-collab/shared";
import { requireTeamRole } from "../middlewares/requireTeamRole.middleware.js";

const router = Router();

router.use(authMiddleware); // every team route requires a logged-in user

router.get("/", teamController.listMyTeams);
router.post("/", validate(createTeamSchema), teamController.createTeam);

router.get("/:id", requireTeamRole("admin", "member"), teamController.getTeam);
router.patch(
  "/:id",
  requireTeamRole("admin"),
  validate(updateTeamSchema),
  teamController.updateTeam,
);

router.post(
  "/:id/members",
  requireTeamRole("admin"),
  validate(addMemberSchema),
  teamController.addMember,
);
router.delete(
  "/:id/members/:userId",
  requireTeamRole("admin"),
  teamController.removeMember,
);
router.patch(
  "/:id/members/:userId/role",
  requireTeamRole("admin"),
  validate(updateMemberRoleSchema),
  teamController.updateMemberRole,
);
router.delete("/:id", requireTeamRole("admin"), teamController.deleteTeam);

export default router;
