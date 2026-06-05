// 用户组业务逻辑：列表（含放行通道）、通道列表、新增/更新（单事务批量更新通道权限）。
const { getPool, withTransaction } = require('../config/db');
const groupRepo = require('../repositories/group.repo');

// 用户组列表，附带「允许通过的通道」聚合信息
async function listGroupsWithDoors() {
  const db = getPool();
  const [groups, doors, ctrlDoors] = await Promise.all([
    groupRepo.listGroups(db),
    groupRepo.listDoors(db),
    groupRepo.listCtrlDoors(db)
  ]);

  return groups.map((group) => {
    const allowedDoorIds = [];
    const allowedDoorCodes = [];
    const allowedDoorNames = [];

    ctrlDoors.forEach((ctrlDoor) => {
      if (!ctrlDoor.group_ids) return;
      const groupIds = ctrlDoor.group_ids.split(',').map((id) => parseInt(id.trim()));
      if (groupIds.includes(group.id)) {
        allowedDoorIds.push(ctrlDoor.door_id);
        const door = doors.find((d) => d.id === ctrlDoor.door_id);
        if (door) {
          allowedDoorCodes.push(door.door_code);
          allowedDoorNames.push(door.door_name);
        }
      }
    });

    return {
      id: group.id,
      group_name: group.group_name,
      allowed_door_ids: allowedDoorIds.join(','),
      allowed_door_codes: allowedDoorCodes.join(','),
      allowed_doors: allowedDoorNames.join(', ')
    };
  });
}

function listDoors() {
  return groupRepo.listDoors(getPool());
}

function listGroupsSimple() {
  return groupRepo.listGroupsByName(getPool());
}

// 解析前端传入的通道选择（allowed_door_codes 优先；二者都按 door_code 处理，与原逻辑一致），
// 借助 code->id 映射得到 pk_door.id 列表。
function resolveAllowedDoorIds({ allowed_door_codes, allowed_door_ids }, doorCodeToId) {
  const raw = allowed_door_codes != null ? allowed_door_codes : allowed_door_ids;
  if (raw == null || raw === '') return [];
  return String(raw)
    .split(',')
    .map((code) => code.trim())
    .filter((code) => Object.prototype.hasOwnProperty.call(doorCodeToId, code))
    .map((code) => doorCodeToId[code]);
}

// 新增或更新用户组：名称 + 通道放行权限，全部在一个事务里完成。
// 通道权限更新方式：一次读出全部 ctrl_door，在内存里算出每个通道的新 group_ids，
// 仅对发生变化的通道做 UPDATE（替代原先「遍历全部通道、逐个 SELECT+UPDATE」的 N+1 写法）。
async function saveUserGroup(payload) {
  const { id, group_name } = payload;

  return withTransaction(async (conn) => {
    // door_code -> door_id 映射
    const doors = await groupRepo.listDoorIdCode(conn);
    const doorCodeToId = {};
    doors.forEach((d) => { doorCodeToId[d.door_code] = d.id; });

    const allowedDoorIds = resolveAllowedDoorIds(payload, doorCodeToId);

    // 确定目标用户组 id（更新沿用，新增取 insertId）
    let groupId;
    if (id) {
      await groupRepo.updateGroupName(conn, id, group_name.trim());
      groupId = parseInt(id);
    } else {
      groupId = await groupRepo.insertGroup(conn, group_name.trim());
    }

    // 一次读出全部通道放行配置，内存计算新成员关系
    const ctrlDoors = await groupRepo.listCtrlDoors(conn);
    const allowedSet = new Set(allowedDoorIds);

    for (const ctrlDoor of ctrlDoors) {
      let current = [];
      if (ctrlDoor.group_ids) {
        current = ctrlDoor.group_ids
          .split(',')
          .map((g) => parseInt(g.trim()))
          .filter((g) => !isNaN(g));
      }

      const shouldInclude = allowedSet.has(ctrlDoor.door_id);
      const hasGroup = current.includes(groupId);

      let next = current;
      if (shouldInclude && !hasGroup) {
        next = [...current, groupId];
      } else if (!shouldInclude && hasGroup) {
        next = current.filter((g) => g !== groupId);
      }

      // 仅在实际变化时写回
      const newStr = next.join(',');
      if (newStr !== (ctrlDoor.group_ids || '')) {
        await groupRepo.updateCtrlDoorGroupIds(conn, ctrlDoor.door_id, newStr);
      }
    }

    return { created: !id };
  });
}

module.exports = { listGroupsWithDoors, listDoors, listGroupsSimple, saveUserGroup };
