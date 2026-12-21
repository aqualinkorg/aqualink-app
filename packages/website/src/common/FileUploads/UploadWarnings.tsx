import React from 'react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  type Theme,
  Typography,
  List,
  ListItem,
  ListItemAvatar,
  ListItemText,
  Avatar,
} from '@mui/material';
import makeStyles from '@mui/styles/makeStyles';
import CloseIcon from '@mui/icons-material/Close';
import WarningIcon from '@mui/icons-material/Warning';
import { yellow } from '@mui/material/colors';

import type { UploadTimeSeriesResult } from 'services/uploadServices';

const YELLOW = yellow[600];

const useStyles = makeStyles((theme: Theme) => ({
  dialogTitle: {
    backgroundColor: theme.palette.primary.main,
  },
  closeButton: {
    position: 'absolute',
    right: theme.spacing(1),
    top: theme.spacing(1),
    color: theme.palette.text.primary,
  },
  avatar: {
    backgroundColor: YELLOW,
  },
}));

function DetailsDialog({ open, details, onClose }: DetailsDialogProps) {
  const classes = useStyles();

  return (
    <Dialog maxWidth="md" fullWidth open={open} onClose={onClose}>
      <DialogTitle className={classes.dialogTitle}>
        <Typography variant="h4">Upload Details</Typography>
        <IconButton
          className={classes.closeButton}
          onClick={onClose}
          size="large"
        >
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent>
        <List>
          {details.map(({ file, ignoredHeaders }, index) =>
            ignoredHeaders?.length ? (
              <ListItem
                key={`${file}-${
                  // biome-ignore lint/suspicious/noArrayIndexKey: pre-existing, kept when switching from ESLint
                  index
                }`}
              >
                <ListItemAvatar>
                  <Avatar className={classes.avatar}>
                    <WarningIcon />
                  </Avatar>
                </ListItemAvatar>
                <ListItemText
                  primary={file}
                  secondary={`
                      These columns are not configured for import yet and were
                      not uploaded: ${ignoredHeaders
                        .map((header) => `"${header}"`)
                        .join(', ')}.
                    `}
                  slotProps={{
                    primary: {
                      color: 'textSecondary',
                      variant: 'h5',
                    },

                    secondary: { variant: 'subtitle1' },
                  }}
                />
              </ListItem>
            ) : null,
          )}
        </List>
      </DialogContent>
    </Dialog>
  );
}

interface DetailsDialogProps {
  open: boolean;
  details: UploadTimeSeriesResult[];
  onClose: () => void;
}

export default DetailsDialog;
