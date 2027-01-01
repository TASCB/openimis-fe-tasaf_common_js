import React, {
  useEffect, useMemo, useRef, useState,
} from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  Button, Grid, IconButton, Tooltip,
} from '@material-ui/core';
import { makeStyles } from '@material-ui/core/styles';
import AddIcon from '@material-ui/icons/Add';
import _debounce from 'lodash/debounce';
import {
  ConstantBasedPicker, Searcher, TextInput, clearConfirm, coreConfirm, formatPageQueryWithCount, graphql,
} from '@openimis/fe-core';
import { ImportDialog } from './ImportDialogKit';

const PAGE_SIZES = [10, 20, 50, 100];
const DEBOUNCE_MS = 400;
const BOOLEANS = ['YES', 'NO'];

const useStyles = makeStyles((theme) => ({
  item: { padding: theme.spacing(1) },
  searcher: {
    '& table': { tableLayout: 'fixed' },
    '& table th': { whiteSpace: 'nowrap' },
    '& table th:last-child, & table td:last-child': {
      width: ({ rowActions }) => 40 * rowActions + 32, whiteSpace: 'nowrap', textAlign: 'right',
    },
  },
}));

const textFilter = (id, value) => (value ? `${id}_Icontains: ${JSON.stringify(value)}` : '');
const optionFilter = (id, value, isBoolean) => {
  if (!value) return '';
  return isBoolean ? `${id}: ${value === 'YES'}` : `${id}: "${value}"`;
};

function SetupFilter({
  module, fields, filters, onChangeFilters,
}) {
  const classes = useStyles({ rowActions: 0 });
  const debounced = _debounce(onChangeFilters, DEBOUNCE_MS);
  return (
    <Grid container>
      {fields.map(({
        id, label, constants, isBoolean,
      }) => (
        <Grid item xs={12} sm={6} md={3} key={id} className={classes.item}>
          {constants || isBoolean ? (
            <ConstantBasedPicker
              module={module}
              label={label}
              constants={constants ?? BOOLEANS}
              value={filters?.[id]?.value ?? null}
              onChange={(value) => onChangeFilters([{ id, value, filter: optionFilter(id, value, isBoolean) }])}
            />
          ) : (
            <TextInput
              module={module}
              label={label}
              value={filters?.[id]?.value ?? ''}
              onChange={(value) => debounced([{ id, value, filter: textFilter(id, value) }])}
            />
          )}
        </Grid>
      ))}
    </Grid>
  );
}

const pageOf = (action, entity) => {
  const errors = action?.payload?.errors || action?.payload?.response?.errors;
  if (action?.error || errors) throw new Error(errors?.map((e) => e.message).join('; ') || 'error');
  return action.payload.data[entity];
};

export function SetupSearcher({
  module, entity, projection, params = [], filters, columns, rowActions = [], title, addLabel, onAdd, onOpen,
  defaultOrderBy, reloadKey, isSelected,
}) {
  const classes = useStyles({ rowActions: rowActions.length });
  const dispatch = useDispatch();
  const [state, setState] = useState({ items: [], pageInfo: {}, isLoading: false });
  const lastParams = useRef(null);
  const request = useRef(0);

  const fetch = async (searcherParams) => {
    lastParams.current = searcherParams;
    request.current += 1;
    const current = request.current;
    setState((s) => ({ ...s, isLoading: true, error: null }));
    let next;
    try {
      const page = pageOf(await dispatch(graphql(
        formatPageQueryWithCount(entity, [...params, ...searcherParams], projection), 'TASAF_SETUP_LIST',
      )), entity);
      next = {
        items: page.edges.map((edge) => edge.node),
        pageInfo: { totalCount: page.totalCount, ...page.pageInfo },
        isLoaded: true,
      };
    } catch (error) {
      next = { items: [], pageInfo: {}, error: { message: error.message } };
    }
    if (current === request.current) setState({ ...next, isLoading: false });
  };
  useEffect(() => { if (lastParams.current) fetch(lastParams.current); }, [reloadKey]);
  useEffect(() => () => { request.current += 1; }, []);

  const FilterPane = useMemo(() => filters && ((props) => (
    // eslint-disable-next-line react/jsx-props-no-spreading
    <SetupFilter module={module} fields={filters} {...props} />
  )), []);

  const actionsOf = (row) => rowActions.map((action) => action(row)).filter(Boolean).map(({ label, icon, onClick }) => (
    <Tooltip title={label} key={label}>
      <IconButton size="small" aria-label={label} onClick={() => onClick(row)}>{icon}</IconButton>
    </Tooltip>
  ));

  return (
    <div className={classes.searcher}>
      <Searcher
        module={module}
        FilterPane={FilterPane}
        fetch={fetch}
        items={state.items}
        itemsPageInfo={state.pageInfo}
        fetchedItems={state.isLoaded}
        fetchingItems={state.isLoading}
        errorItems={state.error}
        tableTitle={title(state.pageInfo.totalCount ?? 0)}
        headers={() => [...columns.map((column) => column.label), 'emptyLabel']}
        sorts={() => [...columns.map(({ sort }) => (sort ? [sort, true] : null)), null]}
        itemFormatters={() => [...columns.map((column) => column.render), actionsOf]}
        rowsPerPageOptions={PAGE_SIZES}
        defaultPageSize={PAGE_SIZES[1]}
        defaultOrderBy={defaultOrderBy}
        rowIdentifier={(row) => row.id}
        rowHighlighted={(_, row) => !!isSelected?.(row)}
        onDoubleClick={onOpen}
        enableActionButtons={!!onAdd}
        searcherActionsPosition="header-right"
        searcherActions={[{
          label: addLabel, icon: <AddIcon />, onClick: onAdd, authorized: !!onAdd,
        }]}
      />
    </div>
  );
}

export function FormDialog({
  title, cancelLabel, saveLabel, canSave, busy, onSave, onClose, maxWidth = 'md', children,
}) {
  return (
    <ImportDialog
      title={title}
      closeLabel={cancelLabel}
      busy={busy}
      onClose={onClose}
      maxWidth={maxWidth}
      actions={(
        <>
          <Button onClick={onClose} disabled={busy}>{cancelLabel}</Button>
          <Button variant="contained" color="primary" onClick={onSave} disabled={!canSave || busy}>{saveLabel}</Button>
        </>
      )}
    >
      <Grid container spacing={2}>{children}</Grid>
    </ImportDialog>
  );
}

export function useDeleteConfirm(describe, onConfirmed) {
  const dispatch = useDispatch();
  const confirmed = useSelector((state) => state.core.confirmed);
  const [item, setItem] = useState(null);

  useEffect(() => {
    if (item) {
      const { title, message } = describe(item);
      dispatch(coreConfirm(title, message));
    }
  }, [item]);
  useEffect(() => {
    if (item && confirmed) onConfirmed(item);
    if (confirmed !== null) setItem(null);
  }, [confirmed]);
  useEffect(() => () => { dispatch(clearConfirm(null)); }, []);

  return setItem;
}
